import { useEffect, useState } from "react";
import Editor from "@monaco-editor/react";
import {
  Activity, ArrowDown, ArrowUp, Bot, Braces, Check, ChevronDown,
  ChevronRight, CircleDot, Code2, Command, File, FileCode2, Folder,
  FolderOpen, GitBranch, History, Menu, MessageSquare, MoreHorizontal,
  PanelLeftClose, Play, Plus, Search, Settings2, ShieldCheck, Sparkles,
  Terminal, X
} from "lucide-react";

type ChatMessage = { role: "user" | "assistant"; content: string };
type FileItem = { name: string; path: string; language: string };

const starterFiles: FileItem[] = [
  { name: "src", path: "src", language: "folder" },
  { name: "App.tsx", path: "src/App.tsx", language: "typescript" },
  { name: "main.tsx", path: "src/main.tsx", language: "typescript" },
  { name: "index.css", path: "src/index.css", language: "css" },
  { name: "package.json", path: "package.json", language: "json" },
  { name: "README.md", path: "README.md", language: "markdown" }
];

const starterCode = `// Welcome to W-Code
// Your AI-native software engineering workspace.

export default function App() {
  return (
    <main className="app">
      <h1>Build something remarkable.</h1>
      <p>Describe a task to your W-Code agent.</p>
    </main>
  );
}
`;

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: "I'm W-Code, your AI software engineer. I can inspect your workspace, create files and help you implement features. What are we building?" }
  ]);
  const [prompt, setPrompt] = useState("");
  const [activeFile, setActiveFile] = useState("src/App.tsx");
  const [code, setCode] = useState(starterCode);
  const [busy, setBusy] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<"files" | "agent" | null>(null);
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [status, setStatus] = useState("Agent ready");
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/health").then(r => r.json()).then(data => setApiOnline(data.status === "online")).catch(() => setApiOnline(false));
  }, []);

  async function sendPrompt(text = prompt) {
    const value = text.trim();
    if (!value || busy) return;
    setMessages(prev => [...prev, { role: "user", content: value }]);
    setPrompt("");
    setBusy(true);
    setStatus("Thinking");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: value })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Agent request failed");
      setMessages(prev => [...prev, { role: "assistant", content: data.reply }]);
      setStatus("Task completed");
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Unknown error";
      setMessages(prev => [...prev, { role: "assistant", content: "I couldn't reach the agent backend. Check that the API is running and GEMINI_API_KEY is configured.\n\n" + reason }]);
      setStatus("Connection issue");
    } finally {
      setBusy(false);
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
          <span className="workspace-label">WORKSPACE <b> / </b> untitled-project</span>
        </div>
        <div className="top-actions">
          <span className="branch-chip"><GitBranch size={13}/> main</span>
          <span className="connection"><i className={apiOnline ? "online" : "offline"}/>{apiOnline ? "Agent connected" : apiOnline === false ? "API offline" : "Connecting"}</span>
          <button className="icon-button" aria-label="Settings"><Settings2 size={17}/></button>
          <div className="avatar">C</div>
        </div>
      </header>

      <div className="workspace">
        <aside className={`file-sidebar ${mobilePanel === "files" ? "mobile-visible" : ""}`}>
          <div className="panel-heading"><span>EXPLORER</span><div><button className="tiny-icon" title="Search"><Search size={14}/></button><button className="tiny-icon" title="More"><MoreHorizontal size={15}/></button></div></div>
          <div className="project-root"><ChevronDown size={14}/><FolderOpen size={15}/><strong>UNTITLED-PROJECT</strong></div>
          <div className="file-tree">
            <div className="tree-row"><ChevronDown size={13}/><Folder size={15}/><span>src</span></div>
            <button className={`tree-row file-row ${activeFile === "src/App.tsx" ? "selected" : ""}`} onClick={() => setActiveFile("src/App.tsx")}><span className="tree-indent"/><FileCode2 size={14}/><span>App.tsx</span></button>
            <button className={`tree-row file-row ${activeFile === "src/main.tsx" ? "selected" : ""}`} onClick={() => setActiveFile("src/main.tsx")}><span className="tree-indent"/><FileCode2 size={14}/><span>main.tsx</span></button>
            <button className={`tree-row file-row ${activeFile === "src/index.css" ? "selected" : ""}`} onClick={() => setActiveFile("src/index.css")}><span className="tree-indent"/><Braces size={14}/><span>index.css</span></button>
            <button className={`tree-row file-row ${activeFile === "package.json" ? "selected" : ""}`} onClick={() => setActiveFile("package.json")}><span className="tree-indent"/><File size={14}/><span>package.json</span></button>
            <button className={`tree-row file-row ${activeFile === "README.md" ? "selected" : ""}`} onClick={() => setActiveFile("README.md")}><span className="tree-indent"/><File size={14}/><span>README.md</span></button>
          </div>
          <div className="sidebar-bottom"><div className="side-tool"><History size={15}/> Timeline</div><div className="side-tool"><Activity size={15}/> Source Control</div></div>
          <button className="mobile-close" onClick={() => setMobilePanel(null)}><X size={17}/> Close panel</button>
        </aside>

        <main className="editor-column">
          <div className="tabbar">
            <div className="file-tab"><FileCode2 size={14}/>{activeFile.split("/").pop()}<span className="dirty-dot"/></div>
            <div className="tab-actions"><span className="language-tag">{activeFile.endsWith(".tsx") ? "TypeScript React" : activeFile.endsWith(".css") ? "CSS" : "Text"}</span><button className="tiny-icon"><MoreHorizontal size={16}/></button></div>
          </div>
          <div className="editor-wrap">
            <div className="editor-breadcrumb"><span>src</span><ChevronRight size={12}/><strong>{activeFile.split("/").pop()}</strong></div>
            <Editor
              height="100%"
              theme="vs"
              language={activeFile.endsWith(".tsx") ? "typescript" : activeFile.endsWith(".css") ? "css" : activeFile.endsWith(".json") ? "json" : "markdown"}
              value={code}
              onChange={value => setCode(value || "")}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                fontFamily: "JetBrains Mono, monospace",
                lineNumbers: "on",
                scrollBeyondLastLine: false,
                automaticLayout: true,
                wordWrap: "on",
                padding: { top: 18 }
              }}
            />
          </div>
          <div className={`terminal-panel ${terminalOpen ? "expanded" : "collapsed"}`}>
            <div className="terminal-head">
              <div><button onClick={() => setTerminalOpen(!terminalOpen)} className="terminal-tab"><Terminal size={14}/> TERMINAL <ChevronDown size={12}/></button><span className="terminal-tab muted">OUTPUT</span></div>
              <button className="tiny-icon" onClick={() => setTerminalOpen(false)}><X size={14}/></button>
            </div>
            {terminalOpen && <div className="terminal-content"><span className="terminal-prompt">➜</span><span> W-Code terminal is ready.</span><span className="terminal-muted"> Shell execution will be enabled in the next milestone.</span></div>}
          </div>
          <div className="statusbar"><span><GitBranch size={12}/> main</span><span><CircleDot size={12}/> {status}</span><span>UTF-8</span><span>Ln 1, Col 1</span></div>
        </main>

        <aside className={`agent-panel ${mobilePanel === "agent" ? "mobile-visible" : ""}`}>
          <div className="agent-header"><div className="agent-title"><div className="agent-icon"><Sparkles size={16}/></div><div><strong>W-Code Agent</strong><small>SOFTWARE ENGINEER</small></div></div><button className="tiny-icon"><MoreHorizontal size={17}/></button></div>
          <div className="agent-model"><span className="model-dot"/> Gemini <ChevronDown size={13}/><span className="model-divider"/> <ShieldCheck size={13}/> Workspace safe
          </div>
          <div className="chat-scroll">
            {messages.map((message, index) => <div className={`chat-message ${message.role}`} key={index}>
              {message.role === "assistant" ? <div className="assistant-avatar"><Bot size={15}/></div> : null}
              <div className="message-body"><div className="message-meta">{message.role === "assistant" ? "W-CODE" : "YOU"}</div><p>{message.content}</p></div>
            </div>)}
            {busy && <div className="thinking"><span/><span/><span/> W-Code is thinking</div>}
          </div>
          <div className="quick-prompts"><button onClick={() => sendPrompt("Inspect the project structure and explain the main files.")}> <Search size={12}/> Understand codebase</button><button onClick={() => sendPrompt("Review the active file and suggest improvements.")}><Sparkles size={12}/> Review code</button></div>
          <div className="prompt-box">
            <textarea value={prompt} onChange={e => setPrompt(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendPrompt(); } }} placeholder="Ask W-Code to build, fix or explain..." rows={3}/>
            <div className="prompt-footer"><div><button className="tiny-icon" title="Add context"><Plus size={15}/></button><span>Ask anything about your code</span></div><button className="send-button" disabled={busy || !prompt.trim()} onClick={() => sendPrompt()}>{busy ? <span className="spinner"/> : <ArrowUp size={17}/>}</button></div>
          </div>
          <div className="agent-disclaimer">W-Code can make mistakes. Review changes before shipping.</div>
          <button className="mobile-close" onClick={() => setMobilePanel(null)}><X size={17}/> Close agent</button>
        </aside>
      </div>
      <nav className="mobile-nav"><button onClick={() => setMobilePanel("files")}><Folder size={17}/> Files</button><button onClick={() => setMobilePanel(null)}><Code2 size={17}/> Editor</button><button onClick={() => setMobilePanel("agent")}><Bot size={17}/> Agent</button></nav>
    </div>
  );
}
