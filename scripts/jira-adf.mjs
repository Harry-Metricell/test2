/** Flatten Jira's Atlassian Document Format without splitting inline text nodes. */
export function flattenAdf(node, parentType = '') {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) {
    const separator = parentType === 'paragraph' || parentType === 'heading' ? '' : '\n';
    return node.map((child) => flattenAdf(child, parentType)).filter(Boolean).join(separator);
  }
  if (node.type === 'text') return node.text || '';

  const own = node.text || '';
  const children = node.content ? flattenAdf(node.content, node.type) : '';
  if (node.type === 'bulletList' || node.type === 'orderedList') return children;
  if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'listItem') {
    return [own, children].filter(Boolean).join(' ').trim();
  }
  return [own, children].filter(Boolean).join(' ').trim();
}

/** Extract the Jira acceptance-criteria section from its flattened description. */
export function acceptanceCriteria(descriptionText) {
  const lines = descriptionText.replace(/\\n/g, '\n').split(/\r?\n/);
  const headingText = (line) => line.trim().replace(/^#{1,6}\s+/, '').replace(/[*_]+/g, '');
  const heading = /^(?:#{1,6}\s+)?(?:\*{1,2}|_{1,2})?Acceptance (?:Criteria|Criterion)(?:\*{1,2}|_{1,2})?(?:\s*:(?:\*{1,2}|_{1,2})?\s*(.*))?$/i;
  const start = lines.findIndex((line) => heading.test(line.trim()));
  if (start !== -1) {
    const first = heading.exec(lines[start].trim())[1] || '';
    const criteria = first ? [first] : [];
    for (const line of lines.slice(start + 1)) {
      const text = line.trim();
      if (/^(?:#{1,6}\s+|(?:-{3,}|\*{3,}|_{3,})$)/.test(text)
          || /^(?:Object Change List|User Documentation|Documentation(?: Notes)?|Guide(?: Update| Notes)?|Notes|Out of Scope|Implementation Notes|Merge Requests)(?:\s*:.*)?$/i.test(headingText(text))) break;
      const item = text.replace(/^(?:(?:[-*+]|\d+[.)])\s+)(?:\[[ xX]\]\s+)?/, '');
      if (item) criteria.push(item);
    }
    return criteria;
  }

  const concise = descriptionText.replace(/\s+/g, ' ').trim();
  if (!concise || concise.length > 500 || !/\b(should|must|shall|able to)\b/i.test(concise)) return [];

  const sentences = concise.split(/(?<=[.!?])\s+/).map((line) => line.trim()).filter(Boolean);
  const actions = sentences.filter((line) => !/\b(?:should|must|shall) work\.?$/i.test(line));
  return actions.length ? actions : [concise];
}

