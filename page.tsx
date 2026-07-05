'use client';

import { useState, useRef } from 'react';

type Evaluation = {
  overall_score?: number;
  letter_grade?: string;
  summary?: string;
  strengths?: string[];
  improvements?: string[];
};

type PaperResult = {
  file: File;
  status: 'pending' | 'done' | 'error';
  raw: string;
  evaluation?: Evaluation;
  error?: string;
};

function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default function Home() {
  const [handbook, setHandbook] = useState<File | null>(null);
  const [handbookError, setHandbookError] = useState('');
  const [papers, setPapers] = useState<File[]>([]);
  const [dragHandbook, setDragHandbook] = useState(false);
  const [dragPapers, setDragPapers] = useState(false);
  const [grading, setGrading] = useState(false);
  const [results, setResults] = useState<PaperResult[]>([]);
  const [progressLabel, setProgressLabel] = useState('');

  const handbookInput = useRef<HTMLInputElement>(null);
  const papersInput = useRef<HTMLInputElement>(null);

  const ready = !!handbook && papers.length > 0;

  function onHandbookChosen(file: File | undefined) {
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setHandbookError('Only PDF files are accepted for the handbook.');
      return;
    }
    setHandbookError('');
    setHandbook(file);
  }

  function onPapersChosen(files: File[]) {
    const pdfs = files.filter((f) => f.type === 'application/pdf');
    setPapers((prev) => [...prev, ...pdfs]);
  }

  async function gradeOnePaper(handbookFile: File, paper: File, index: number) {
    const formData = new FormData();
    formData.append('handbook', handbookFile);
    formData.append('paper', paper);

    const response = await fetch('/api/grade', { method: 'POST', body: formData });
    if (!response.ok || !response.body) {
      const message = await response.text().catch(() => 'Grading request failed.');
      setResults((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], status: 'error', error: message };
        return next;
      });
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let raw = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      raw += decoder.decode(value, { stream: true });
      setResults((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], raw };
        return next;
      });
    }

    const cleaned = raw.replace(/```json|```/g, '').trim();
    try {
      const evaluation: Evaluation = JSON.parse(cleaned);
      setResults((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], status: 'done', evaluation };
        return next;
      });
    } catch {
      setResults((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], status: 'error', error: 'Could not parse the grading response as JSON.' };
        return next;
      });
    }
  }

  async function beginGrading() {
    if (!handbook || papers.length === 0) return;
    setGrading(true);
    setResults(papers.map((f) => ({ file: f, status: 'pending', raw: '' })));

    for (let i = 0; i < papers.length; i++) {
      setProgressLabel(`Grading ${i + 1} of ${papers.length}…`);
      await gradeOnePaper(handbook, papers[i], i);
    }

    setProgressLabel(`Done — graded ${papers.length} paper${papers.length > 1 ? 's' : ''} against the handbook.`);
    setGrading(false);
  }

  return (
    <div className="wrap">
      <header>
        <div className="wordmark">Professor <span>X</span></div>
        <div className="step-indicator">STEP 01 / 06 — UPLOAD</div>
      </header>

      <div className="breadcrumb">
        <span className="current">Upload</span><span className="sep">·</span>
        <span>Rubrics</span><span className="sep">·</span>
        <span>Batch Grading</span><span className="sep">·</span>
        <span>Evaluation</span><span className="sep">·</span>
        <span>Reports</span>
      </div>

      <h1 className="lede">Bring your handbook and your papers to the desk.</h1>
      <p className="sub">
        Professor X reads your grading standard once, then applies it consistently across every paper you hand it.
        Start by uploading both.
      </p>

      <div className="grid">
        {/* Handbook dropzone */}
        <div
          className={`dropzone ${dragHandbook ? 'drag' : ''} ${handbook ? 'filled' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragHandbook(true); }}
          onDragLeave={(e) => { e.preventDefault(); setDragHandbook(false); }}
          onDrop={(e) => {
            e.preventDefault();
            setDragHandbook(false);
            onHandbookChosen(Array.from(e.dataTransfer.files)[0]);
          }}
        >
          <div className="dz-label">Required · PDF only</div>
          <h3 className="dz-title">Grading handbook</h3>
          <p className="dz-hint">The rubric or standard Professor X should grade against. One document, one source of truth.</p>
          <button type="button" className="dz-cta" onClick={() => handbookInput.current?.click()}>Choose PDF</button>
          <input
            ref={handbookInput}
            type="file"
            accept="application/pdf"
            onChange={(e) => onHandbookChosen(e.target.files?.[0])}
          />
          {handbookError && <div className="error-msg">{handbookError}</div>}
          {handbook && (
            <div className="file-list">
              <div className="file-row">
                <span className="file-name">{handbook.name}</span>
                <span className="file-size">{fmtSize(handbook.size)}</span>
                <button className="remove-btn" onClick={() => setHandbook(null)}>&times;</button>
                <span className="stamp">RECEIVED</span>
              </div>
            </div>
          )}
        </div>

        {/* Papers dropzone */}
        <div
          className={`dropzone ${dragPapers ? 'drag' : ''} ${papers.length ? 'filled' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragPapers(true); }}
          onDragLeave={(e) => { e.preventDefault(); setDragPapers(false); }}
          onDrop={(e) => {
            e.preventDefault();
            setDragPapers(false);
            onPapersChosen(Array.from(e.dataTransfer.files));
          }}
        >
          <div className="dz-label">Required · One or more</div>
          <h3 className="dz-title">Term papers</h3>
          <p className="dz-hint">The student submissions to evaluate. Add them one at a time or all at once.</p>
          <button type="button" className="dz-cta" onClick={() => papersInput.current?.click()}>Add papers</button>
          <input
            ref={papersInput}
            type="file"
            accept="application/pdf"
            multiple
            onChange={(e) => { onPapersChosen(Array.from(e.target.files || [])); e.currentTarget.value = ''; }}
          />
          {papers.length > 0 && (
            <div className="file-list">
              {papers.map((f, i) => (
                <div className="file-row" key={`${f.name}-${i}`}>
                  <span className="file-name">{f.name}</span>
                  <span className="file-size">{fmtSize(f.size)}</span>
                  <button className="remove-btn" onClick={() => setPapers((prev) => prev.filter((_, idx) => idx !== i))}>&times;</button>
                  <span className="stamp">RECEIVED</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="action-bar">
        <div className="readiness">
          {ready
            ? <>Ready — handbook plus <b>{papers.length}</b> paper{papers.length > 1 ? 's' : ''}.</>
            : <>Waiting on {[!handbook && 'handbook', papers.length === 0 && 'at least one paper'].filter(Boolean).length} item(s) — {[!handbook && 'handbook', papers.length === 0 && 'at least one paper'].filter(Boolean).join(' and ')}.</>
          }
        </div>
        <button className={`begin-btn ${grading ? 'loading' : ''}`} disabled={!ready || grading} onClick={beginGrading}>
          {grading ? 'Grading…' : 'Begin grading →'}
        </button>
      </div>

      {results.length > 0 && (
        <div className="progress-panel">
          <div className="progress-head">
            {grading && <span className="spinner" />} {progressLabel}
          </div>

          {results.map((r, i) => (
            <div className={`result-card ${r.status}`} key={`${r.file.name}-${i}`}>
              <div className="result-head">
                <span className="result-name">{r.file.name}</span>
                <span className="result-grade">
                  {r.status === 'pending' && <span className="spinner" />}
                  {r.status === 'done' && `${r.evaluation?.letter_grade ?? '—'} · ${r.evaluation?.overall_score ?? '—'}/100`}
                  {r.status === 'error' && 'Failed'}
                </span>
              </div>

              {r.status === 'pending' && (
                <>
                  <div className="result-summary">Grading in progress…</div>
                  {r.raw && <div className="raw-stream">{r.raw.slice(-300)}</div>}
                </>
              )}

              {r.status === 'done' && r.evaluation && (
                <>
                  <div className="result-summary">{r.evaluation.summary}</div>
                  <div className="result-cols">
                    <div>
                      <h4>Strengths</h4>
                      <ul>{(r.evaluation.strengths || []).map((s, idx) => <li key={idx}>{s}</li>)}</ul>
                    </div>
                    <div>
                      <h4>Needs work</h4>
                      <ul>{(r.evaluation.improvements || []).map((s, idx) => <li key={idx}>{s}</li>)}</ul>
                    </div>
                  </div>
                </>
              )}

              {r.status === 'error' && (
                <div className="result-error-text">{r.error}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
