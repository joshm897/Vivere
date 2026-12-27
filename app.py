import json, os
from pathlib import Path
from typing import List, Literal, Optional

import streamlit as st
from dotenv import load_dotenv
from google import genai
from pydantic import BaseModel

load_dotenv()
MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
SAVE = Path(__file__).with_name("goals.json")

class Goal(BaseModel):
    id: str
    name: str
    timeframe: Literal["short", "medium", "long", "unknown"]
    is_end: Optional[bool] = None
    is_action: Optional[bool] = None

class Link(BaseModel):
    source: str
    target: str
    effect: Literal["helps", "hurts"]
    weight: Optional[float] = None

class Result(BaseModel):
    goals: List[Goal]
    links: List[Link]

RULES = """You record a person's goals. Return new or changed goals and links only.
Reuse existing ids. A link goes from a goal to the goal it helps or hurts.
Only record what the person said; never invent reasons or steps.
Keep goals in the person's wording, including outcomes they want to prevent; do not categorize them.
The question tells you which goal id the answer is about.
Set is_end true only if they want it for its own sake (e.g. 'I enjoy it', 'it's just me').
Set is_action true only if it is an action they say or clearly show they know how to do and can do.
Set a link weight from 0 to 1 only if they say how much it matters."""

def load():
    if SAVE.exists():
        return normalize_data(json.loads(SAVE.read_text(encoding="utf-8")))
    return {"goals": [], "links": []}

def normalize_data(data):
    for goal in data["goals"]:
        goal.pop("kind", None)
    return data

def merge(data, result):
    normalize_data(data)
    goals = {g["id"]: g for g in data["goals"]}
    for g in result.goals:
        goals[g.id] = {**goals.get(g.id, {}), **g.model_dump(exclude_none=True)}
    links = {(l["source"], l["target"]): l for l in data["links"]}

    def reaches(a, b):
        return a == b or any(reaches(t, b) for s, t in links if s == a)

    for l in result.links:
        if l.source in goals and l.target in goals and not reaches(l.target, l.source):
            old = links.get((l.source, l.target), {})
            links[(l.source, l.target)] = {**old, **l.model_dump(exclude_none=True)}
    return {"goals": list(goals.values()), "links": list(links.values())}

def next_gap(data):
    helps = [l for l in data["links"] if l["effect"] == "helps"]
    for g in data["goals"]:
        has_parent = any(l["source"] == g["id"] for l in helps)
        has_child = any(l["target"] == g["id"] for l in helps)
        if not (g.get("is_end") or has_parent or g.get("skip_why")):
            return g, "why", f'Why do you want this: "{g["name"]}"?'
        if not (g.get("is_action") or has_child or g.get("skip_how")):
            return g, "how", f'How will you achieve this: "{g["name"]}"?'
    return None

def question(data):
    gap = next_gap(data)
    if gap:
        return gap[2]
    if data["goals"]:
        return "Every branch is complete or skipped. Add another goal."
    return ("Tell me your goals. Each can be a big end goal (like freedom) or a "
            "step on the way (like an internship). Include outcomes you want to prevent, too.")

def ask(data, text):
    gap = next_gap(data)
    about = f' (about goal id {gap[0]["id"]})' if gap else ""
    prompt = (f"Current graph: {json.dumps(data)}\n"
              f"Question{about}: {question(data)}\nPerson says: {text}")
    client = genai.Client()
    out = client.interactions.create(
        model=MODEL, system_instruction=RULES, input=prompt, store=False,
        generation_config={"thinking_level": "low"},
        response_format={"type": "text", "mime_type": "application/json",
                         "schema": Result.model_json_schema()})
    return Result.model_validate_json(out.output_text)

def draw(data):
    q = json.dumps
    lines = ["digraph { rankdir=BT; node [shape=box, style=rounded];"]
    for g in data["goals"]:
        lines.append(f'{q(g["id"])} [label={q(g["name"])}, color=gray];')
    for l in data["links"]:
        style = "dashed" if l["effect"] == "hurts" else "solid"
        label = q(str(l.get("weight") or ""))
        lines.append(f'{q(l["source"])} -> {q(l["target"])} [style={style}, label={label}];')
    return "\n".join(lines) + "}"

st.title("Goal Collector")
if not os.getenv("GEMINI_API_KEY"):
    st.error("No GEMINI_API_KEY found. Check your .env file.")
    st.stop()

def save():
    SAVE.write_text(json.dumps(st.session_state.data, indent=2), encoding="utf-8")

if "chat" not in st.session_state:
    st.session_state.data = load()
    st.session_state.chat = []

for role, message in st.session_state.chat:
    st.chat_message(role).write(message)

asked = question(st.session_state.data)
st.chat_message("assistant").write(asked)

gap = next_gap(st.session_state.data)
if gap and st.button("I don't know / skip"):
    gap[0]["skip_" + gap[1]] = True
    save()
    st.rerun()

if text := st.chat_input("Your answer..."):
    try:
        with st.spinner("Thinking..."):
            result = ask(st.session_state.data, text)
        st.session_state.data = merge(st.session_state.data, result)
        save()
        st.session_state.chat += [("assistant", asked), ("user", text)]
        st.rerun()
    except Exception as e:
        st.error(f"Request failed: {e}")

if st.session_state.data["goals"]:
    st.subheader("Your goal graph")
    st.graphviz_chart(draw(st.session_state.data))
    st.download_button("Download goals.json",
                       json.dumps(st.session_state.data, indent=2), "goals.json")
