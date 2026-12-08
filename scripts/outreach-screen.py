import contextlib
import hashlib
import io
import json
import socket
import sys

MAX_INPUT_BYTES = 512 * 1024
MAX_TEXT_BYTES = 32 * 1024
MAX_ITEMS = 100
POLICY = "elcaro-local-outreach-v1"


def held(content_hash=None, reason="scan_error"):
    return {
        "content_sha256": content_hash,
        "status": "held",
        "reason": reason,
        "risk": None,
        "detector_classes": [],
        "policy": POLICY,
        "coverage": 0,
        "action_approval": "required",
        "execution_enabled": False,
    }


def screen(text, engine, apply_policy, provider, mode):
    if not isinstance(text, str):
        return held(reason="invalid_input")
    content_hash = hashlib.sha256(text.encode("utf-8")).hexdigest()
    if not text.strip() or len(text.encode("utf-8")) > MAX_TEXT_BYTES:
        return held(content_hash, "input_limit")
    try:
        result = apply_policy(
            [{"role": "user", "content": text}],
            provider.OPENAI,
            mode.BLOCK,
            untrusted_paths={"messages[0]"},
            deep_analysis=False,
            engine=engine,
        )
        if len(result.parts) != 1:
            return held(content_hash)
        part = result.parts[0]
        if (
            part.path != "messages[0]"
            or part.content_sha256 != content_hash
            or part.content_type.value != "document"
            or part.scan.deep_analysis_used
        ):
            return held(content_hash)
        flagged = bool(
            result.blocked
            or part.scan.quarantined
            or part.action != "none"
            or part.scan.risk_level.value != "safe"
            or part.scan.flagged_techniques
            or part.scan.indicators
        )
        return {
            **held(content_hash),
            "status": "held" if flagged else "screened",
            "reason": "flagged" if flagged else "clean",
            "risk": part.scan.risk_level.value,
            "detector_classes": sorted({t.value for t in part.scan.flagged_techniques}),
            "coverage": 1,
        }
    except Exception:
        return held(content_hash)


def no_network(*args, **kwargs):
    raise RuntimeError("Local scanner network disabled")


def deny_side_effects(event, args):
    if event in {"socket.__new__", "socket.connect", "subprocess.Popen", "os.system"}:
        raise RuntimeError("Local scanner side effect disabled")


def run():
    raw = sys.stdin.buffer.read(MAX_INPUT_BYTES + 1)
    if len(raw) > MAX_INPUT_BYTES:
        return {"items": [held(reason="input_limit")]}
    request = json.loads(raw)
    if not isinstance(request, dict) or set(request) != {"texts"}:
        return {"items": [held(reason="invalid_input")]}
    texts = request["texts"]
    if not isinstance(texts, list) or not 1 <= len(texts) <= MAX_ITEMS:
        return {"items": [held(reason="invalid_input")]}
    sys.path.insert(0, sys.argv[1])
    socket.socket = no_network
    socket.create_connection = no_network
    sys.addaudithook(deny_side_effects)
    from core import IpiDetectionEngine, Mode, Provider, apply_policy

    engine = IpiDetectionEngine(
        classifier=None,
        serv_reasoner=None,
        jev_reasoner=None,
        laya_reasoner=None,
        jev_vl_reasoner=None,
        canary_registry=None,
    )
    return {"items": [screen(t, engine, apply_policy, Provider, Mode) for t in texts]}


if __name__ == "__main__":
    try:
        # Scanner diagnostics and exceptions must never echo retrieved content.
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            response = run()
    except Exception:
        response = {"items": [held()]}
    print(json.dumps(response, sort_keys=True))
