import { type FormEvent, useCallback, useEffect, useState } from "react";
import Editor from "@monaco-editor/react";
import {
  Activity, ArrowUp, Bot, Braces, Check, ChevronDown, ChevronRight,
  CircleDot, Code2, File, FileCode2, Folder, FolderOpen, GitBranch,
  History, LogOut, Menu, MoreHorizontal, Save, Search, Settings2, ShieldCheck,
  Sparkles, Terminal, X
} from "lucide-react";

type ChatMessage = { role: "user" | "assistant"; content: string };
function apiFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers || {});
  return fetch(path, { ...init, headers, credentials: "include" });
}
type FileItem = { name: string; path: string; language: string };

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: "I'm W-Code, your AI software engineer. I can inspect your project, create and edit files, and help you build. What are we making today?" }
  ]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [prompt, setPrompt] = useState("");
  const [activeFile, setActiveFile] = useState("");
  const [code, setCode] = useState("");
  const [language, setLanguage] = useState("python");
  const [dirty, setDirty] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<"files" | "agent" | null>(null);
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [status, setStatus] = useState("Agent ready");
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [accessRequired, setAccessRequired] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [loginInput, setLoginInput] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [stdin, setStdin] = useState("");
  const [runOutput, setRunOutput] = useState("");
  const [runError, setRunError] = useState("");
  const [running, setRunning] = useState(false);
  const [executionMs, setExecutionMs] = useState<number | null>(null);

  const loadFiles = useCallback(async () => {
    const response = await apiFetch("/api/files");
    if (!response.ok) throw new Error("Could not load project files.");
    const data = await response.json();
    const nextFiles: FileItem[] = data.files || [];
    setFiles(nextFiles);
    return nextFiles;
  }, []);

  const openFile = useCallback(async (path: string) => {
    if (dirty && !window.confirm("You have unsaved changes. Discard them and open another file?")) return;
    setLoadingFile(true);
    try {
      const response = await apiFetch(`/api/file?path=${encodeURIComponent(path)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not open file.");
      setActiveFile(path);
      setCode(data.content);
      setLanguage(data.language || "plaintext");
      setDirty(false);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not open file.");
    } finally {
      setLoadingFile(false);
    }
  }, [dirty]);

  const saveFile = useCallback(async () => {
    if (!activeFile || saving) return;
    setSaving(true);
    try {
      const response = await apiFetch("/api/file", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: activeFile, content: code })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not save file.");
      setDirty(false);
      setStatus("All changes saved");
      setNotice(data.message || "File saved.");
      setFiles(data.files || []);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save file.");
      setStatus("Save failed");
    } finally {
      setSaving(false);
    }
  }, [activeFile, code, saving]);

  useEffect(() => {
    let cancelled = false;
    async function initializeWorkspace() {
      try {
        const healthResponse = await apiFetch("/api/health");
        if (!healthResponse.ok) throw new Error("The W-Code API is not responding.");
        const health = await healthResponse.json();
        if (cancelled) return;
        setApiOnline(true);
        if (health.status === "needs_api_key") setNotice("Backend is reachable. Add GEMINI_API_KEY to enable Gemini responses.");
        setAccessRequired(true);
        if (!health.access_configured) {
          setAuthenticated(false);
          setNotice("Private login is not configured on the server. The owner must add ACCESS_PASSWORD_HASH and SESSION_SECRET.");
          return;
        }
        const authStatus = await apiFetch("/api/auth/status");
        const authData = await authStatus.json();
        if (!authStatus.ok || !authData.authenticated) {
          setAuthenticated(false);
          return;
        }
        setAuthenticated(true);
        const found = await loadFiles();
        if (cancelled) return;
        if (found.length) {
          const first = found.find(file => file.path.endsWith(".py")) || found[0];
          const response = await apiFetch(`/api/file?path=${encodeURIComponent(first.path)}`);
          const data = await response.json();
          if (!cancelled && response.ok) {
            setActiveFile(first.path);
            setCode(data.content);
            setLanguage(data.language || "plaintext");
          }
        }
      } catch {
        if (!cancelled) {
          setApiOnline(false);
          setNotice("Connect the W-Code backend and check its environment variables.");
        }
      }
    }
    void initializeWorkspace();
    return () => { cancelled = true; };
  }, [loadFiles]);

  useEffect(() => {
    const handleSave = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveFile();
      }
    };
    window.addEventListener("keydown", handleSave);
    return () => window.removeEventListener("keydown", handleSave);
  }, [saveFile]);


  async function runCode() {
    if (!code.trim() || running) return;
    setRunning(true);
    setRunOutput("");
    setRunError("");
    setExecutionMs(null);
    setStatus("Running code");
    setTerminalOpen(true);
    try {
      const response = await apiFetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, code, stdin })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Execution failed.");
      setRunOutput(data.output || "");
      setRunError([data.compile_output, data.stderr].filter(Boolean).join("\n"));
      setExecutionMs(typeof data.execution_ms === "number" ? data.execution_ms : null);
      setStatus(data.status === "success" ? "Execution completed" : "Execution error");
    } catch (error) {
      setRunError(error instanceof Error ? error.message : "Runner unavailable.");
      setStatus("Execution failed");
    } finally {
      setRunning(false);
    }
  }

  async function sendPrompt(text = prompt) {
    const value = text.trim();
    if (!value || busy) return;
    setMessages(prev => [...prev, { role: "user", content: value }]);
    setPrompt("");
    setBusy(true);
    setStatus("Thinking");
    try {
      const response = await apiFetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: value, history: messages.slice(1).slice(-16) })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Agent request failed");
      setMessages(prev => [...prev, { role: "assistant", content: data.reply }]);
      const refreshed = await loadFiles();
      if (activeFile && !dirty && refreshed.some(file => file.path === activeFile)) {
        const current = await apiFetch(`/api/file?path=${encodeURIComponent(activeFile)}`);
        if (current.ok) {
          const fileData = await current.json();
          setCode(fileData.content);
          setLanguage(fileData.language || "plaintext");
          setDirty(false);
        }
      } else if (refreshed.length && !activeFile) {
        await openFile(refreshed[0].path);
      } else if (dirty) {
        setNotice("Agent updated the workspace. Your unsaved editor changes were kept; save or reopen the file to reconcile them.");
      }
      setStatus("Task completed");
      if (!dirty) setNotice("Workspace refreshed after agent task.");
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Unknown error";
      setMessages(prev => [...prev, { role: "assistant", content: "I couldn't complete that request. Check the backend and GEMINI_API_KEY.\n\n" + reason }]);
      setStatus("Connection issue");
    } finally {
      setBusy(false);
    }
  }

  async function logoutWorkspace() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } finally {
      setAuthenticated(false);
      setFiles([]);
      setActiveFile("");
      setCode("");
      setDirty(false);
      setNotice("You have been signed out.");
    }
  }

  async function unlockWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = loginInput;
    if (!password || loginBusy) return;
    setLoginBusy(true);
    setLoginError("");
    try {
      const response = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || "Password was rejected.");
      setAuthenticated(true);
      setLoginInput("");
      const found = await loadFiles();
      if (found.length) await openFile(found.find(file => file.path.endsWith(".py"))?.path || found[0].path);
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Could not unlock workspace.");
    } finally {
      setLoginBusy(false);
    }
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand-lockup">
          <button className="mobile-menu icon-button" onClick={() => setMobilePanel(mobilePanel ? null : "files")} aria-label="Toggle files"><Menu size={19}/></button>
          <div className="brand-mark">W<span>&lt;/&gt;</span></div>
          <div className="brand-copy"><strong>W-Code</strong><small>by CüS Studio®</small></div>
          <span className="top-divider"/>
          <span className="workspace-label">WORKSPACE <b> / </b> my-project</span>
        </div>
        <div className="top-actions">
          <span className="branch-chip"><GitBranch size={13}/> workspace</span>
          <span className="connection"><i className={apiOnline ? "online" : "offline"}/>{apiOnline ? "API reachable" : apiOnline === false ? "API offline" : "Connecting"}</span>
          <button className="icon-button" aria-label="Settings"><Settings2 size={17}/></button>{authenticated && <button className="icon-button" aria-label="Log out" title="Log out" onClick={() => void logoutWorkspace()}><LogOut size={17}/></button>}
          <div className="avatar">C</div>
        </div>
      </header>

      <div className="workspace">
        <aside className={`file-sidebar ${mobilePanel === "files" ? "mobile-visible" : ""}`}>
          <div className="panel-heading"><span>EXPLORER</span><div><button className="tiny-icon" title="Refresh files" onClick={() => loadFiles()}><Search size={14}/></button><button className="tiny-icon" title="More"><MoreHorizontal size={15}/></button></div></div>
          <div className="project-root"><ChevronDown size={14}/><FolderOpen size={15}/><strong>MY-PROJECT</strong></div>
          <div className="file-tree">
            {files.length === 0 && <div className="empty-files">No project files yet.</div>}
            {files.map(file => <button key={file.path} className={`tree-row file-row ${activeFile === file.path ? "selected" : ""}`} onClick={() => { void openFile(file.path); setMobilePanel(null); }}>
              {file.language === "python" || file.language === "typescript" || file.language === "javascript" ? <FileCode2 size={14}/> : file.language === "css" ? <Braces size={14}/> : <File size={14}/>}
              <span title={file.path}>{file.path}</span>
            </button>)}
          </div>
          <div className="sidebar-bottom"><div className="side-tool"><History size={15}/> Timeline <span className="coming-soon">SOON</span></div><div className="side-tool"><Activity size={15}/> Source Control <span className="coming-soon">SOON</span></div></div>
          <button className="mobile-close" onClick={() => setMobilePanel(null)}><X size={17}/> Close panel</button>
        </aside>

        <main className="editor-column">
          <div className="tabbar">
            <div className="file-tab"><FileCode2 size={14}/>{activeFile ? activeFile.split("/").pop() : "No file open"}{dirty && <span className="dirty-dot"/>}</div>
            <div className="tab-actions"><select className="language-select" aria-label="Programming language" value={language} onChange={event => setLanguage(event.target.value)}><option value="python">Python</option><option value="javascript">JavaScript</option><option value="typescript">TypeScript</option><option value="java">Java</option><option value="c">C</option><option value="cpp">C++</option><option value="go">Go</option><option value="rust">Rust</option><option value="ruby">Ruby</option><option value="php">PHP</option><option value="bash">Bash</option><option value="csharp">C#</option><option value="kotlin">Kotlin</option></select><button className="run-button" onClick={() => void runCode()} disabled={running || !code.trim()}>{running ? "Running…" : "▶ Run"}</button><button className="save-button" onClick={() => void saveFile()} disabled={!dirty || saving}><Save size={13}/>{saving ? "Saving" : "Save"}</button></div>
          </div>
          <div className="editor-wrap">
            <div className="editor-breadcrumb"><span>workspace</span><ChevronRight size={12}/><strong>{activeFile || "Select a file"}</strong>{loadingFile && <span className="loading-label">Loading…</span>}</div>
            <Editor
              height="100%"
              theme="vs-dark"
              language={language}
              value={code}
              onChange={value => { setCode(value || ""); setDirty(true); }}
              options={{
                minimap: { enabled: false }, fontSize: 13,
                fontFamily: "JetBrains Mono, monospace", lineNumbers: "on",
                scrollBeyondLastLine: false, automaticLayout: true,
                wordWrap: "on", padding: { top: 18 },
                readOnly: !activeFile || loadingFile
              }}
            />
          </div>
          <div className={`terminal-panel ${terminalOpen ? "expanded" : "collapsed"}`}>
            <div className="terminal-head">
              <div><button onClick={() => setTerminalOpen(!terminalOpen)} className="terminal-tab"><Terminal size={14}/> TERMINAL <ChevronDown size={12}/></button><span className="terminal-tab muted">OUTPUT</span></div>
              <button className="tiny-icon" onClick={() => setTerminalOpen(false)}><X size={14}/></button>
            </div>
            {terminalOpen && <div className="runner-panel">
              <div className="stdin-panel"><label>STANDARD INPUT</label><textarea value={stdin} onChange={event => setStdin(event.target.value)} placeholder="Enter input for your program..." rows={2}/></div>
              <div className="output-panel"><div className="output-heading">OUTPUT {executionMs !== null && <span>{executionMs} ms</span>}</div>
                {running ? <div className="runner-empty">Executing in isolated runner…</div> : runOutput || runError ? <pre className="runner-output">{[runOutput, runError].filter(Boolean).join("\n")}</pre> : <div className="runner-empty">Run your program to see output here.</div>}
              </div>
            </div>}
          </div>
          <div className="statusbar"><span><GitBranch size={12}/> workspace</span><span><CircleDot size={12}/> {status}</span><span>UTF-8</span><span>{dirty ? "Unsaved changes" : "Saved"}</span></div>
          {notice && <div className="editor-notice" onClick={() => setNotice("")}>{notice}<X size={12}/></div>}
        </main>

        <aside className={`agent-panel ${mobilePanel === "agent" ? "mobile-visible" : ""}`}>
          <div className="agent-header"><div className="agent-title"><div className="agent-icon"><Sparkles size={16}/></div><div><strong>W-Code Agent</strong><small>SOFTWARE ENGINEER</small></div></div><button className="tiny-icon"><MoreHorizontal size={17}/></button></div>
          <div className="agent-model"><span className="model-dot"/> Gemini <ChevronDown size={13}/><span className="model-divider"/> <ShieldCheck size={13}/> Workspace safe</div>
          <div className="chat-scroll">
            {messages.map((message, index) => <div className={`chat-message ${message.role}`} key={index}>
              {message.role === "assistant" ? <div className="assistant-avatar"><Bot size={15}/></div> : null}
              <div className="message-body"><div className="message-meta">{message.role === "assistant" ? "W-CODE" : "YOU"}</div><p>{message.content}</p></div>
            </div>)}
            {busy && <div className="thinking"><span/><span/><span/> W-Code is thinking</div>}
          </div>
          <div className="quick-prompts"><button onClick={() => sendPrompt("Use the project index to map the codebase, identify its stack, entry points, and important symbols, then explain the architecture.")}><Search size={12}/> Map project</button><button onClick={() => sendPrompt("Review the currently open file and suggest improvements.")}><Sparkles size={12}/> Review code</button></div>
          <div className="prompt-box">
            <textarea value={prompt} onChange={e => setPrompt(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void sendPrompt(); } }} placeholder="Ask W-Code to build, fix or explain..." rows={3}/>
            <div className="prompt-footer"><div><span>AI can edit workspace files</span></div><button className="send-button" disabled={busy || !prompt.trim()} onClick={() => void sendPrompt()}>{busy ? <span className="spinner"/> : <ArrowUp size={17}/>}</button></div>
          </div>
          <div className="agent-disclaimer">W-Code can make mistakes. Review changes before shipping.</div>
          <button className="mobile-close" onClick={() => setMobilePanel(null)}><X size={17}/> Close agent</button>
        </aside>
      </div>
      {accessRequired && !authenticated && <div className="access-overlay">
        <form className="access-card" onSubmit={unlockWorkspace}>
          <div className="access-brand">W<span>&lt;/&gt;</span></div>
          <h2>Private workspace</h2>
          <p>Enter your private Codebox owner password.</p>
          <input type="password" autoComplete="current-password" value={loginInput} onChange={event => setLoginInput(event.target.value)} placeholder="Owner password" />
          {loginError && <div className="access-error">{loginError}</div>}
          <button type="submit" disabled={!loginInput.trim() || loginBusy}>{loginBusy ? "Signing in…" : "Sign in"}</button>
          <small>Your password is checked on the server. The session is stored in a protected cookie.</small>
        </form>
      </div>}
      <nav className="mobile-nav"><button onClick={() => setMobilePanel("files")}><Folder size={17}/> Files</button><button onClick={() => setMobilePanel(null)}><Code2 size={17}/> Editor</button><button onClick={() => setMobilePanel("agent")}><Bot size={17}/> Agent</button></nav>
    </div>
  );
}
