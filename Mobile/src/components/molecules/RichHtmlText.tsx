import React from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import { APP_COLORS } from '../../theme/paperTheme';

interface InlineSpan {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
}

type BlockKind = 'h1' | 'h2' | 'h3' | 'p' | 'li';

interface HtmlBlock {
  kind: BlockKind;
  align: 'left' | 'center' | 'right';
  bullet?: string;
  spans: InlineSpan[];
}

function decodeEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function parseInlineSpans(rawHtml: string): InlineSpan[] {
  const normalized = rawHtml.replace(/<br\s*\/?>/gi, '\n');
  const tokens = normalized.split(/(<\/?(?:strong|b|em|i|u|s|del|span)[^>]*>)/gi);
  const spans: InlineSpan[] = [];
  let bold = 0;
  let italic = 0;
  let underline = 0;
  let strike = 0;

  for (const token of tokens) {
    if (!token) continue;
    const lower = token.toLowerCase();
    if (lower.startsWith('<strong') || lower.startsWith('<b')) {
      bold += 1;
      continue;
    }
    if (lower === '</strong>' || lower === '</b>') {
      bold = Math.max(0, bold - 1);
      continue;
    }
    if (lower.startsWith('<em') || lower.startsWith('<i')) {
      italic += 1;
      continue;
    }
    if (lower === '</em>' || lower === '</i>') {
      italic = Math.max(0, italic - 1);
      continue;
    }
    if (lower.startsWith('<u')) {
      underline += 1;
      continue;
    }
    if (lower === '</u>') {
      underline = Math.max(0, underline - 1);
      continue;
    }
    if (lower.startsWith('<s') && !lower.startsWith('<span')) {
      strike += 1;
      continue;
    }
    if (lower.startsWith('<del')) {
      strike += 1;
      continue;
    }
    if (lower === '</s>' || lower === '</del>') {
      strike = Math.max(0, strike - 1);
      continue;
    }
    if (lower.startsWith('<span') || lower === '</span>') {
      continue;
    }
    const cleanText = decodeEntities(token.replace(/<[^>]+>/g, ''));
    if (cleanText) {
      spans.push({
        text: cleanText,
        bold: bold > 0,
        italic: italic > 0,
        underline: underline > 0,
        strike: strike > 0,
      });
    }
  }
  return spans;
}

function extractAlign(attrs: string): 'left' | 'center' | 'right' {
  const match = /text-align:\s*(center|right|left)/i.exec(attrs);
  if (!match) return 'left';
  return match[1].toLowerCase() as 'left' | 'center' | 'right';
}

function parseHtmlBlocks(html: string): HtmlBlock[] {
  const blocks: HtmlBlock[] = [];
  const blockRegex = /<(h1|h2|h3|p|ul|ol)([^>]*)>([\s\S]*?)<\/\1>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null = null;

  while ((match = blockRegex.exec(html)) !== null) {
    if (match.index > lastIndex) {
      const stray = decodeEntities(html.slice(lastIndex, match.index).replace(/<[^>]+>/g, '')).trim();
      if (stray) {
        blocks.push({ kind: 'p', align: 'left', spans: [{ text: stray, bold: false, italic: false, underline: false, strike: false }] });
      }
    }
    lastIndex = match.index + match[0].length;
    const tag = match[1].toLowerCase();
    const attrs = match[2] ?? '';
    const inner = match[3] ?? '';

    if (tag === 'ul' || tag === 'ol') {
      const liRegex = /<li([^>]*)>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null = null;
      let idx = 1;
      while ((liMatch = liRegex.exec(inner)) !== null) {
        const liContent = liMatch[2].replace(/<\/?p[^>]*>/gi, '');
        blocks.push({
          kind: 'li',
          align: extractAlign(liMatch[1] ?? ''),
          bullet: tag === 'ol' ? `${idx}.` : '•',
          spans: parseInlineSpans(liContent),
        });
        idx += 1;
      }
    } else {
      const kind = (tag === 'h1' || tag === 'h2' || tag === 'h3' ? tag : 'p') as BlockKind;
      blocks.push({
        kind,
        align: extractAlign(attrs),
        spans: parseInlineSpans(inner),
      });
    }
  }

  if (blocks.length === 0 && html.trim()) {
    blocks.push({
      kind: 'p',
      align: 'left',
      spans: parseInlineSpans(html),
    });
  }

  return blocks;
}

function spanStyle(span: InlineSpan): TextStyle {
  const decorations: Array<'underline' | 'line-through'> = [];
  if (span.underline) decorations.push('underline');
  if (span.strike) decorations.push('line-through');
  return {
    ...(span.bold ? { fontWeight: '800' } : {}),
    ...(span.italic ? { fontStyle: 'italic' } : {}),
    ...(decorations.length > 0 ? { textDecorationLine: decorations.join(' ') as TextStyle['textDecorationLine'] } : {}),
  };
}

export const RichHtmlText: React.FC<{ html: string }> = ({ html }) => {
  const blocks = React.useMemo(() => parseHtmlBlocks(html), [html]);

  return (
    <View style={styles.root}>
      {blocks.map((block, index) => {
        const baseStyle =
          block.kind === 'h1'
            ? styles.h1
            : block.kind === 'h2'
            ? styles.h2
            : block.kind === 'h3'
            ? styles.h3
            : styles.p;
        const alignStyle: TextStyle = { textAlign: block.align };

        if (block.kind === 'li') {
          return (
            <View key={`b-${index}`} style={styles.listRow}>
              <Text style={[styles.p, styles.bullet]}>{block.bullet}</Text>
              <Text style={[styles.p, styles.listText, alignStyle]}>
                {block.spans.map((span, sIdx) => (
                  <Text key={`s-${sIdx}`} style={spanStyle(span)}>
                    {span.text}
                  </Text>
                ))}
              </Text>
            </View>
          );
        }

        if (block.spans.length === 0) {
          return <View key={`b-${index}`} style={styles.spacer} />;
        }

        return (
          <Text key={`b-${index}`} style={[baseStyle, alignStyle]}>
            {block.spans.map((span, sIdx) => (
              <Text key={`s-${sIdx}`} style={spanStyle(span)}>
                {span.text}
              </Text>
            ))}
          </Text>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    gap: 10,
  },
  h1: {
    color: APP_COLORS.textPrimary,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
  },
  h2: {
    color: APP_COLORS.textPrimary,
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '800',
  },
  h3: {
    color: APP_COLORS.textPrimary,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '700',
  },
  p: {
    color: APP_COLORS.textPrimary,
    fontSize: 14.5,
    lineHeight: 21,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingLeft: 4,
  },
  bullet: {
    fontWeight: '700',
  },
  listText: {
    flex: 1,
  },
  spacer: {
    height: 6,
  },
});
