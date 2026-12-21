#!/usr/bin/env python3
"""Builds and signs the "KanaQ" iOS shortcut that forwards a bank SMS to the app.

macOS only: signing needs the Shortcuts app and an iCloud sign-in.

    python3 scripts/build-shortcut.py https://kanaq.amja.workers.dev
        Public, keyless copy → public/KanaQ.shortcut. Whoever adds it pastes their key
        into the shortcut's first Text box.

    python3 scripts/build-shortcut.py https://kanaq.amja.workers.dev --personal
        Ready-to-go copy with the live key inside. It is read from the remote database,
        signed here, and stored back in that database (never in this repo), where the app
        serves it only to a signed-in session and only while that key is current.
        Re-run after issuing a new key.

Neither copy asks configuration questions: Shortcuts' configure screen proved unreliable,
so the import is a plain "Add Shortcut".
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import plistlib
import subprocess
import sys
import tempfile
import uuid
from pathlib import Path

OBJ = "￼"  # Shortcuts' placeholder character for an inline variable
PLACEHOLDER = "PASTE-YOUR-KANAQ-KEY-HERE"

args = [a for a in sys.argv[1:] if not a.startswith("--")]
personal = "--personal" in sys.argv
base = (args[0] if args else "https://kanaq.amja.workers.dev").rstrip("/")
endpoint = f"{base}/api/ingest"
root = Path(__file__).resolve().parent.parent
wrangler_env = {**os.environ, "XDG_CONFIG_HOME": str(Path.home() / ".config" / "kanaq-cloudflare")}


def d1(sql: str | None = None, file: str | None = None) -> list:
    cmd = ["npx", "wrangler", "d1", "execute", "kanaq-db", "--remote", "--json"]
    cmd += ["--command", sql] if sql else ["--file", file]
    r = subprocess.run(cmd, cwd=root, env=wrangler_env, capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit(f"Database call failed: {r.stderr[-400:] or r.stdout[-400:]}")
    # File runs print upload progress around the JSON; only queries need parsing.
    return json.loads(r.stdout) if sql else []


key = PLACEHOLDER
if personal:
    rows = d1("SELECT value FROM settings WHERE key = 'ingest_token'")[0]["results"]
    if not rows:
        sys.exit("No key yet: open the app once and set your passcode first.")
    key = rows[0]["value"]

key_uuid = str(uuid.uuid4()).upper()
url_uuid = str(uuid.uuid4()).upper()
post_uuid = str(uuid.uuid4()).upper()


def text(s: str) -> dict:
    return {"Value": {"string": s, "attachmentsByRange": {}}, "WFSerializationType": "WFTextTokenString"}


def text_with(prefix: str, attachment: dict) -> dict:
    return {
        "Value": {"string": f"{prefix}{OBJ}", "attachmentsByRange": {f"{{{len(prefix)}, 1}}": attachment}},
        "WFSerializationType": "WFTextTokenString",
    }


def output_of(action_uuid: str) -> dict:
    return {"Type": "ActionOutput", "OutputUUID": action_uuid, "OutputName": "Text"}


shortcut_input_as_text = {
    "Type": "ExtensionInput",
    "Aggrandizements": [{"Type": "WFCoercionVariableAggrandizement", "CoercionItemClass": "WFStringContentItem"}],
}

actions = [
    # 0: your key
    {"WFWorkflowActionIdentifier": "is.workflow.actions.gettext", "WFWorkflowActionParameters": {"UUID": key_uuid, "WFTextActionText": key}},
    # 1: your KanaQ address
    {"WFWorkflowActionIdentifier": "is.workflow.actions.gettext", "WFWorkflowActionParameters": {"UUID": url_uuid, "WFTextActionText": endpoint}},
    # 2: POST the message the trigger handed over (nothing else) to KanaQ
    {
        "WFWorkflowActionIdentifier": "is.workflow.actions.downloadurl",
        "WFWorkflowActionParameters": {
            "UUID": post_uuid,
            "WFURL": text_with("", output_of(url_uuid)),
            "WFHTTPMethod": "POST",
            "ShowHeaders": True,
            "WFHTTPHeaders": {
                "Value": {"WFDictionaryFieldValueItems": [{"WFItemType": 0, "WFKey": text("Authorization"), "WFValue": text_with("Bearer ", output_of(key_uuid))}]},
                "WFSerializationType": "WFDictionaryFieldValue",
            },
            "WFHTTPBodyType": "JSON",
            "WFJSONValues": {
                "Value": {"WFDictionaryFieldValueItems": [{"WFItemType": 0, "WFKey": text("text"), "WFValue": text_with("", shortcut_input_as_text)}]},
                "WFSerializationType": "WFDictionaryFieldValue",
            },
        },
    },
]

any_input = [
    "WFAppContentItem", "WFAppStoreAppContentItem", "WFArticleContentItem", "WFContactContentItem", "WFDateContentItem",
    "WFEmailAddressContentItem", "WFFolderContentItem", "WFGenericFileContentItem", "WFImageContentItem",
    "WFiTunesProductContentItem", "WFLocationContentItem", "WFDCMapsLinkContentItem", "WFAVAssetContentItem",
    "WFPDFContentItem", "WFPhoneNumberContentItem", "WFRichTextContentItem", "WFSafariWebPageContentItem",
    "WFStringContentItem", "WFURLContentItem",
]

workflow = {
    "WFWorkflowClientVersion": "5037.0.17",
    "WFWorkflowMinimumClientVersion": 900,
    "WFWorkflowMinimumClientVersionString": "900",
    "WFWorkflowIcon": {"WFWorkflowIconStartColor": 4271458815, "WFWorkflowIconGlyphNumber": 59446},
    "WFWorkflowTypes": [],
    # Accept any input so a Message trigger can hand its message straight over. No clipboard fallback.
    "WFWorkflowInputContentItemClasses": any_input,
    "WFWorkflowHasShortcutInputVariables": True,
    "WFWorkflowOutputContentItemClasses": [],
    "WFWorkflowHasOutputFallback": False,
    "WFQuickActionSurfaces": [],
    "WFWorkflowImportQuestions": [],
    "WFWorkflowActions": actions,
}

with tempfile.TemporaryDirectory() as tmp:
    unsigned = Path(tmp) / "KanaQ-unsigned.shortcut"
    signed = Path(tmp) / "KanaQ.shortcut"
    with open(unsigned, "wb") as f:
        plistlib.dump(workflow, f, fmt=plistlib.FMT_BINARY)
    r = subprocess.run(["shortcuts", "sign", "--mode", "anyone", "--input", str(unsigned), "--output", str(signed)], capture_output=True, text=True)
    if r.returncode != 0 or not signed.exists():
        sys.exit(f"Signing failed: {r.stderr or r.stdout}")
    data = signed.read_bytes()

    if not personal:
        out = root / "public" / "KanaQ.shortcut"
        out.write_bytes(data)
        out.chmod(0o644)
        print(f"Keyless shortcut for {endpoint} → {out.relative_to(root)} ({len(data)} bytes)")
    else:
        # Same fingerprint the Worker computes (base64url SHA-256), so a rotated key retires this file.
        fingerprint = base64.urlsafe_b64encode(hashlib.sha256(key.encode()).digest()).decode().rstrip("=")
        blob = base64.b64encode(data).decode()
        sql = Path(tmp) / "store.sql"
        sql.write_text(
            "INSERT INTO settings (key, value) VALUES ('shortcut_file', '%s') ON CONFLICT(key) DO UPDATE SET value = excluded.value;\n"
            "INSERT INTO settings (key, value) VALUES ('shortcut_file_key', '%s') ON CONFLICT(key) DO UPDATE SET value = excluded.value;\n"
            % (blob, fingerprint)
        )
        d1(file=str(sql))
        print(f"Ready-to-go shortcut for {endpoint} stored in the app's database ({len(data)} bytes).")
