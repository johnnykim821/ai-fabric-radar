import React, { useState } from 'react';
import { Copy, Check, Terminal, Info, Sparkles } from 'lucide-react';

interface RichMarkdownProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  // Parse **bold**, `code`, and bare https links cleanly
  const tokens: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s)<>]+)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-slate-100">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${keyIdx++}`}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-900 border border-slate-700/80 text-[12px] font-mono text-cyan-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      tokens.push(
        <a
          key={`a-${keyIdx++}`}
          href={token}
          target="_blank"
          rel="noreferrer"
          className="text-cyan-300 underline decoration-cyan-500/40 hover:text-cyan-200 break-all"
        >
          {token}
        </a>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

const CodeFenceBlock: React.FC<{ lang: string; code: string }> = ({ lang, code }) => {
  const [copied, setCopied] = useState(false);
  const isMermaid = lang.toLowerCase() === 'mermaid';

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="rounded-lg border border-slate-800 bg-[#050811] overflow-hidden my-3">
      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-900/90 border-b border-slate-800 text-xs font-mono text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Terminal className="w-3.5 h-3.5 text-cyan-400" />
          {isMermaid ? 'Mermaid 架构拓扑源码（可复制预览）' : lang || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-cyan-300 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" /> 已复制
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" /> 复制
            </>
          )}
        </button>
      </div>
      <pre className="p-4 text-xs font-mono text-cyan-100/90 overflow-x-auto leading-6">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const RichMarkdown: React.FC<RichMarkdownProps> = ({ content }) => {
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      elements.push(<hr key={`hr-${i}`} className="border-slate-800/90 my-4" />);
      i++;
      continue;
    }

    // Fenced code block ```lang
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      elements.push(<CodeFenceBlock key={`code-${i}`} lang={lang} code={codeLines.join('\n')} />);
      continue;
    }

    // Subheadings ### and ####
    if (trimmed.startsWith('#### ')) {
      elements.push(
        <h6 key={`h4-${i}`} className="text-sm sm:text-[15px] font-bold text-cyan-200 pt-2">
          {renderInline(trimmed.slice(5))}
        </h6>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      elements.push(
        <h5
          key={`h3-${i}`}
          className="text-[15px] sm:text-base font-bold text-emerald-300 pt-3 pb-1 border-b border-slate-800/70"
        >
          {renderInline(trimmed.slice(4))}
        </h5>
      );
      i++;
      continue;
    }

    // Obsidian Callout / Blockquote `> ...`
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      let calloutTitle = '';
      let isImportant = false;
      if (quoteLines[0] && /^\[!(note|important|tip|warning)\]/i.test(quoteLines[0])) {
        const headerMatch = quoteLines[0].match(/^\[!(note|important|tip|warning)\]\s*(.*)$/i);
        if (headerMatch) {
          isImportant = headerMatch[1].toLowerCase() === 'important' || headerMatch[1].toLowerCase() === 'warning';
          calloutTitle = headerMatch[2].trim() || (isImportant ? '重点提示' : '备注说明');
          quoteLines.shift();
        }
      }
      elements.push(
        <div
          key={`bq-${i}`}
          className={`my-3 rounded-lg border-l-2 p-3.5 text-xs sm:text-sm space-y-1.5 ${
            isImportant
              ? 'border-l-amber-400 bg-amber-500/10 border border-amber-500/25 text-amber-100/90'
              : 'border-l-cyan-400 bg-cyan-500/10 border border-cyan-500/20 text-slate-200'
          }`}
        >
          {calloutTitle && (
            <div
              className={`font-mono text-xs font-semibold flex items-center gap-1.5 ${
                isImportant ? 'text-amber-300' : 'text-cyan-300'
              }`}
            >
              {isImportant ? <Sparkles className="w-3.5 h-3.5" /> : <Info className="w-3.5 h-3.5" />}
              {calloutTitle}
            </div>
          )}
          {quoteLines.map((ql, idx) => (
            <p key={idx} className="leading-relaxed">
              {renderInline(ql.replace(/^-\s+/, '• '))}
            </p>
          ))}
        </div>
      );
      continue;
    }

    // Markdown Table `| ... |`
    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
      const parseCells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseCells(lines[i]);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseCells(lines[i]));
        i++;
      }

      elements.push(
        <div key={`tbl-${i}`} className="my-3 rounded-lg border border-slate-800 overflow-x-auto bg-slate-950/70">
          <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
            <thead>
              <tr className="bg-slate-900/90 border-b border-slate-800 text-slate-300 font-mono">
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {rows.map((r, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-900/40">
                  {r.map((cell, cIdx) => (
                    <td key={cIdx} className="py-2 px-3 text-slate-300 align-top leading-relaxed">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered list `- ` or `• `
    if (/^\s*[-•]\s+/.test(line)) {
      const listItems: { indent: boolean; text: string }[] = [];
      while (i < lines.length && /^\s*[-•]\s+/.test(lines[i])) {
        const raw = lines[i];
        const indent = raw.startsWith('  ') || raw.startsWith('\t');
        listItems.push({ indent, text: raw.replace(/^\s*[-•]\s+/, '').trim() });
        i++;
      }
      elements.push(
        <ul key={`ul-${i}`} className="space-y-1.5 my-2">
          {listItems.map((item, idx) => (
            <li
              key={idx}
              className={`flex items-start gap-2 text-sm text-slate-300 leading-relaxed ${
                item.indent ? 'pl-5 text-slate-400' : ''
              }`}
            >
              <span className="text-cyan-400 mt-1.5 text-[10px] shrink-0">{item.indent ? '◦' : '▸'}</span>
              <span>{renderInline(item.text)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Normal paragraph
    const paraLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !lines[i].trim().startsWith('|') &&
      !/^---+$/.test(lines[i].trim()) &&
      !/^\s*[-•]\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    elements.push(
      <p key={`p-${i}`} className="text-sm sm:text-[15px] text-slate-300 leading-7">
        {renderInline(paraLines.join(' '))}
      </p>
    );
  }

  return <div className="space-y-2.5">{elements}</div>;
};
