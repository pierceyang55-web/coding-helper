'use client';

import { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';

/**
 * The answer contains <details>/<summary> so each solution can fold its code
 * and its complexity derivation away. That means rendering raw HTML, and the
 * HTML comes from a model reading a photograph — a photo could contain text
 * aimed at the model rather than at the reader. So it is sanitized: details,
 * summary and the highlighter's class names are allowed through, everything
 * else that could execute is not.
 *
 * Order matters. rehypeRaw turns the HTML into real nodes, rehypeSanitize
 * prunes them, and rehypeHighlight runs last so the class names it adds are
 * not themselves stripped.
 */
const schema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), 'details', 'summary'],
  attributes: {
    ...defaultSchema.attributes,
    details: [...(defaultSchema.attributes?.details ?? []), 'open'],
    code: [...(defaultSchema.attributes?.code ?? []), ['className', /^language-./, 'math-inline']],
    span: [...(defaultSchema.attributes?.span ?? []), ['className', /^hljs-./]],
  },
};

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function textOf(node: HastNode): string {
  if (node.type === 'text') return node.value ?? '';
  let text = '';
  for (const child of node.children ?? []) {
    text += textOf(child);
  }
  return text;
}

function addClass(node: HastNode, name: string) {
  node.properties = { ...node.properties, className: [name] };
}

/**
 * Tags the parts of each solution the page colours. Runs after sanitize so the
 * classes it adds are kept.
 * - The Intuition label and its bullet list go into one blue box.
 * - The list after "Say it like this": bold action red, italic reason yellow,
 *   and the ⭐ step (the core data structure) gets a faint red background.
 * - The "Careful" line is orange.
 */
function rehypeSolutionParts() {
  function walk(parent: HastNode) {
    const kept: HastNode[] = [];
    let intuitionBox: HastNode | null = null;
    let stepsNext = false;

    for (const child of parent.children ?? []) {
      if (child.type !== 'element') {
        kept.push(child);
        continue;
      }

      // The bullet list right after the Intuition label joins its box
      if (intuitionBox && child.tagName === 'ul') {
        intuitionBox.children?.push(child);
        intuitionBox = null;
        continue;
      }
      intuitionBox = null;

      // The list right after the "Say it like this" label holds the steps
      if (stepsNext && child.tagName === 'ol') {
        addClass(child, 'say-steps');
        for (const item of child.children ?? []) {
          if (item.type === 'element' && textOf(item).trim().startsWith('⭐')) addClass(item, 'key');
        }
      }
      stepsNext = false;

      if (child.tagName === 'p') {
        const text = textOf(child).trim();

        // Wrap the Intuition label in a box; the list after it is added above
        if (text.startsWith('Intuition') || text.startsWith('直覺')) {
          intuitionBox = { type: 'element', tagName: 'div', properties: { className: ['intuition'] }, children: [child] };
          kept.push(intuitionBox);
          continue;
        }
        if (text.startsWith('Say it like this') || text.startsWith('面試這樣講')) stepsNext = true;
        if (text.startsWith('Careful') || text.startsWith('小心')) addClass(child, 'careful');
      }

      walk(child);
      kept.push(child);
    }
    parent.children = kept;
  }
  return (tree: HastNode) => walk(tree);
}

function CodeBlock({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  async function copy() {
    const text = ref.current?.textContent ?? '';
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked — nothing useful to do */
    }
  }

  return (
    <div className="group relative my-4 overflow-hidden rounded-xl ring-1 ring-ink-800">
      <button
        onClick={copy}
        className="absolute right-2 top-2 z-10 rounded-lg bg-ink-800/90 px-2.5 py-1 text-[11px] font-medium text-ink-300 opacity-0 ring-1 ring-ink-700 backdrop-blur transition hover:text-white group-hover:opacity-100 focus:opacity-100"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
      <pre ref={ref}>{children}</pre>
    </div>
  );
}

export default function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-helper">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[
          rehypeRaw,
          [rehypeSanitize, schema],
          rehypeSolutionParts,
          [rehypeHighlight, { detect: true, ignoreMissing: true }],
        ]}
        components={{
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
          details: ({ node, children, ...props }) => {
            // A fold that holds a code block ("See the code") starts open.
            const hasCode = node?.children.some(
              (c) => c.type === 'element' && c.tagName === 'pre'
            );
            return (
              <details {...props} open={hasCode || props.open}>
                {children}
              </details>
            );
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
