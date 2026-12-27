"""Client for a private, self-hosted Piston execution service."""
from __future__ import annotations
import json, os, threading, time, urllib.error, urllib.request
from dataclasses import dataclass

MAX_CODE_BYTES=50_000
MAX_STDIN_BYTES=20_000
MAX_OUTPUT_BYTES=20_000
COMPILE_TIMEOUT_MS=10_000
RUN_TIMEOUT_MS=5_000
MEMORY_LIMIT_BYTES=128*1024*1024
RUN_SLOTS=max(1,min(int(os.getenv("MAX_PARALLEL_RUNS","2")),4))

@dataclass(frozen=True)
class Language:
    id: str
    name: str
    runtime: str
    version: str
    filename: str

LANGUAGES={
 "python":Language("python","Python 3","python","3.10.0","main.py"),
 "javascript":Language("javascript","JavaScript","javascript","18.15.0","main.js"),
 "java":Language("java","Java","java","15.0.2","Main.java"),
 "c":Language("c","C","c","10.2.0","main.c"),
 "cpp":Language("cpp","C++","c++","10.2.0","main.cpp"),
}
_slots=threading.BoundedSemaphore(RUN_SLOTS)
class RunnerUnavailable(Exception): pass
class RunnerBusy(Exception): pass

def list_languages():
    return [{"id":x.id,"name":x.name,"runtime":x.runtime,"version":x.version} for x in LANGUAGES.values()]

def run_code(language: str, code: str, stdin: str=""):
    selected=LANGUAGES.get(language)
    if selected is None: raise ValueError("Unsupported language.")
    if not code.strip(): raise ValueError("Write some code before running.")
    if len(code.encode("utf-8"))>MAX_CODE_BYTES: raise ValueError("Code is too large (50 KB maximum).")
    if len(stdin.encode("utf-8"))>MAX_STDIN_BYTES: raise ValueError("Input is too large (20 KB maximum).")
    piston_url=os.getenv("PISTON_API_URL","").rstrip("/")
    if not piston_url.startswith(("http://","https://")): raise RunnerUnavailable("Private Piston runner is not configured.")
    if "emkc.org" in piston_url: raise RunnerUnavailable("The public Piston service is not permitted. Configure your private runner URL.")
    if not _slots.acquire(timeout=0.15): raise RunnerBusy("The runner is busy. Wait a moment and try again.")
    started=time.monotonic()
    try:
        payload={"language":selected.runtime,"version":selected.version,"files":[{"name":selected.filename,"content":code}],
          "stdin":stdin,"compile_timeout":COMPILE_TIMEOUT_MS,"run_timeout":RUN_TIMEOUT_MS,
          "compile_memory_limit":MEMORY_LIMIT_BYTES,"run_memory_limit":MEMORY_LIMIT_BYTES}
        request=urllib.request.Request(piston_url+"/api/v2/execute",data=json.dumps(payload).encode(),
          headers={"Content-Type":"application/json","Accept":"application/json"},method="POST")
        try:
            with urllib.request.urlopen(request,timeout=18) as response: raw=response.read(100_000)
        except urllib.error.HTTPError as exc: raise RunnerUnavailable(f"Private runner returned HTTP {exc.code}.") from exc
        except (urllib.error.URLError,TimeoutError) as exc: raise RunnerUnavailable("Private runner is unreachable. Try again later.") from exc
        result=json.loads(raw.decode("utf-8"))
        compile_result=result.get("compile") or {}
        run_result=result.get("run") or {}
        compile_output=(compile_result.get("output") or "")[:MAX_OUTPUT_BYTES]
        stdout=(run_result.get("stdout") or "")[:MAX_OUTPUT_BYTES]
        stderr=(run_result.get("stderr") or "")[:MAX_OUTPUT_BYTES]
        exit_code=run_result.get("code")
        signal=run_result.get("signal")
        compile_failed=bool(compile_result) and (compile_result.get("code") not in (0,None) or compile_result.get("signal"))
        timed_out=signal in ("SIGKILL","SIGXCPU") or "time limit" in (stderr+compile_output).lower()
        return {"language":selected.id,"stdout":stdout,"stderr":stderr,"compileOutput":compile_output,
          "exitCode":exit_code,"signal":signal,"stage":"compile" if compile_failed else "run",
          "timeMs":round((time.monotonic()-started)*1000),"timedOut":bool(timed_out),
          "status":"success" if exit_code==0 and not compile_failed and not signal else "error"}
    except (json.JSONDecodeError,UnicodeDecodeError,KeyError,TypeError) as exc:
        raise RunnerUnavailable("Private runner returned an invalid response.") from exc
    finally: _slots.release()
