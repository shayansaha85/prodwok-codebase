import { Mark } from '@tiptap/react';
import type { Note } from '@/types/models';

/** Minimal TipTap underline mark with Ctrl/Cmd+U shortcut. */
export const UnderlineExtension = Mark.create({
  name: 'underline',
  parseHTML() {
    return [
      { tag: 'u' },
      {
        style: 'text-decoration',
        consuming: false,
        getAttrs: (style) => (typeof style === 'string' && style.includes('underline') ? {} : false),
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ['u', HTMLAttributes, 0];
  },
  addKeyboardShortcuts() {
    return {
      'Mod-u': () => this.editor.commands.toggleMark(this.name),
    };
  },
});

interface TipTapNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  content?: TipTapNode[];
}

export interface ExtractedActionItem {
  index: number;
  text: string;
  checked: boolean;
}

function getText(node: TipTapNode): string {
  if (node.text) {
    let out = node.text;
    for (const mark of node.marks ?? []) {
      if (mark.type === 'bold') out = `**${out}**`;
      else if (mark.type === 'italic') out = `*${out}*`;
      else if (mark.type === 'underline') out = `<u>${out}</u>`;
      else if (mark.type === 'code') out = `\`${out}\``;
      else if (mark.type === 'strike') out = `~~${out}~~`;
    }
    return out;
  }
  return (node.content ?? []).map(getText).join('');
}

function getPlainNodeText(node: TipTapNode): string {
  if (node.text) return node.text;
  return (node.content ?? []).map(getPlainNodeText).join('');
}

/**
 * Extracts checklist task items (and bullet items under an "Action Items" heading)
 * so the user can convert any action item into a linked Task in one click.
 */
export function extractActionItems(contentJson: Record<string, unknown>): ExtractedActionItem[] {
  const doc = contentJson as TipTapNode;
  const items: ExtractedActionItem[] = [];
  let inActionSection = false;

  const walk = (nodes: TipTapNode[]) => {
    for (const node of nodes) {
      if (node.type === 'heading') {
        const headingText = getPlainNodeText(node).toLowerCase();
        inActionSection = headingText.includes('action item');
      }
      if (node.type === 'taskItem') {
        const text = getPlainNodeText(node).trim();
        if (text) {
          items.push({
            index: items.length,
            text,
            checked: Boolean(node.attrs?.checked),
          });
        }
        continue;
      }
      if (inActionSection && node.type === 'listItem') {
        const text = getPlainNodeText(node).trim();
        if (text) {
          items.push({
            index: items.length,
            text,
            checked: false,
          });
        }
        continue;
      }
      if (node.content) walk(node.content);
    }
  };

  walk(doc.content ?? []);
  return items;
}

function serializeNode(node: TipTapNode): string {
  switch (node.type) {
    case 'doc':
      return (node.content ?? []).map(serializeNode).filter(Boolean).join('\n\n');
    case 'heading': {
      const level = Number(node.attrs?.level ?? 2);
      const hashes = '#'.repeat(Math.min(Math.max(level, 1), 6));
      return `${hashes} ${getText(node)}`;
    }
    case 'paragraph':
      return getText(node);
    case 'bulletList':
      return (node.content ?? [])
        .map((li) => `- ${(li.content ?? []).map(serializeNode).join(' ').trim()}`)
        .join('\n');
    case 'orderedList':
      return (node.content ?? [])
        .map((li, i) => `${i + 1}. ${(li.content ?? []).map(serializeNode).join(' ').trim()}`)
        .join('\n');
    case 'taskList':
      return (node.content ?? [])
        .map((ti) => {
          const mark = ti.attrs?.checked ? 'x' : ' ';
          const body = (ti.content ?? []).map(serializeNode).join(' ').trim();
          return `- [${mark}] ${body}`;
        })
        .join('\n');
    case 'codeBlock': {
      const lang = typeof node.attrs?.language === 'string' ? node.attrs.language : '';
      return `\`\`\`${lang}\n${getPlainNodeText(node)}\n\`\`\``;
    }
    case 'blockquote':
      return (node.content ?? [])
        .map((child) => `> ${serializeNode(child)}`)
        .join('\n');
    case 'horizontalRule':
      return '---';
    case 'table': {
      const rows = node.content ?? [];
      if (rows.length === 0) return '';
      const lines = rows.map((row) => {
        const cells = (row.content ?? []).map((cell) =>
          (cell.content ?? []).map(serializeNode).join(' ').replace(/\|/g, '\\|').trim(),
        );
        return `| ${cells.join(' | ')} |`;
      });
      if (lines.length > 0) {
        const colCount = rows[0].content?.length ?? 1;
        lines.splice(1, 0, `| ${Array(colCount).fill('---').join(' | ')} |`);
      }
      return lines.join('\n');
    }
    default:
      return (node.content ?? []).map(serializeNode).join('\n');
  }
}

export function noteToMarkdown(note: Note): string {
  const headerLines = [
    `# ${note.title || 'Untitled Meeting Note'}`,
    '',
    `- **Date:** ${note.dateTime ? new Date(note.dateTime).toLocaleString() : 'N/A'}`,
    `- **Attendees:** ${note.attendees.length ? note.attendees.join(', ') : 'None listed'}`,
    '',
    '---',
    '',
  ];
  const body = serializeNode(note.contentJson as TipTapNode);
  return `${headerLines.join('\n')}${body}\n`;
}

export function createMeetingTemplateDoc(): Record<string, unknown> {
  return {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Agenda' }] },
      {
        type: 'bulletList',
        content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '' }] }] }],
      },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Discussion' }] },
      { type: 'paragraph', content: [] },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Decisions' }] },
      {
        type: 'bulletList',
        content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '' }] }] }],
      },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Action Items' }] },
      {
        type: 'taskList',
        content: [
          {
            type: 'taskItem',
            attrs: { checked: false },
            content: [{ type: 'paragraph', content: [{ type: 'text', text: '' }] }],
          },
        ],
      },
    ],
  };
}
