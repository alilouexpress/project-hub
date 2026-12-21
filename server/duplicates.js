/**
 * Repairs common UTF-8 / Windows-1252 mojibake (e.g., "â€”" -> "—", "Ã©" -> "é")
 * purely for comparison/grouping without ever modifying folder names on disk.
 */
function repairMojibake(str) {
  if (!str) return '';
  try {
    if (/[ÃâÂ]/.test(str)) {
      const bytes = Buffer.from(str, 'latin1');
      const decoded = bytes.toString('utf8');
      if (!decoded.includes('\uFFFD')) {
        return decoded;
      }
    }
  } catch {
    // ignore
  }
  return str;
}

const NOISE_WORDS = new Set([
  'bolt',
  'aistudio',
  'ai',
  'studio',
  'backup',
  'bak',
  'before',
  'hero',
  'change',
  'copy',
  'old',
  'new',
  'final',
  'v',
  'ver',
  'version',
  'test',
  'starter',
  'website',
  'site',
  'web',
  'app',
  'page',
  'page',
  'premium',
  'showcase',
  'ultra',
  'luxury',
  'the',
  'and',
  'in',
  'de',
  'du',
  'la',
  'le',
  'en',
  'votre',
]);

/**
 * Normalizes a project name into a canonical base key and meaningful tokens.
 */
export function normalizeProjectName(rawName) {
  const repaired = repairMojibake(rawName || '');
  const ascii = repaired
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // Strip dates like 27112026, 12-12-2026, 2026-12-12, trailing (3)
  let cleaned = ascii
    .replace(/\(\s*\d+\s*\)/g, ' ')
    .replace(/\b\d{1,2}[-_.]\d{1,2}[-_.]\d{4}\b/g, ' ')
    .replace(/\b\d{4}[-_.]\d{1,2}[-_.]\d{1,2}\b/g, ' ')
    .replace(/\b\d{6,8}\b/g, ' ')
    .replace(/(aistudio|bolt)/gi, ' $1 ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

  // Split glued tokens with numbers like "tolier6" -> "tolier", "avocat2" -> "avocat"
  cleaned = cleaned.replace(/([a-z]+)(\d+)/gi, '$1 $2').trim();

  // Normalize minor spelling/variant tokens for grouping
  const rawTokens = cleaned
    .split(/\s+/)
    .filter(Boolean)
    .filter((t) => !/^\d+$/.test(t));

  const tokens = rawTokens
    .filter((t) => !NOISE_WORDS.has(t) && t.length >= 2)
    .map((t) => {
      if (t === 'tolier' || t === 'tolie') return 'tolier';
      if (t === 'avocate' || t === 'avocats' || t === 'avocat') return 'avocat';
      if (t === 'dentasoft') return 'dentalsoft';
      return t;
    });

  const uniqueTokens = [...new Set(tokens)];
  const compactKey = uniqueTokens.join('') || rawTokens.join('') || ascii.replace(/\s+/g, '');

  return {
    repaired,
    ascii,
    tokens: uniqueTokens,
    compactKey,
    primaryToken: uniqueTokens[0] || compactKey,
  };
}

function jaccardSimilarity(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function areSimilar(normA, normB, projA, projB) {
  if (!normA.compactKey || !normB.compactKey) return false;

  // Exact normalized key match (handles dates, mojibake, version numbers, backup tags)
  if (normA.compactKey === normB.compactKey) return true;

  // Same package.json name (non-generic)
  const pkgA = (projA.packageName || '').toLowerCase().trim();
  const pkgB = (projB.packageName || '').toLowerCase().trim();
  const genericPkgs = new Set([
    '',
    'app',
    'web',
    'client',
    'frontend',
    'backend',
    'server',
    'api',
    'vite-project',
    'vite-react-typescript-starter',
    'vite-starter',
    'react-app',
    'react-example',
    'react-vite',
    'rest-express',
    'next-app',
    'nextjs-app',
    'my-app',
    'my-project',
    'my-next-app',
    'my-v0-project',
    'project',
    'starter',
    'template',
    'website',
    'bolt-app',
    'bolt-starter',
    'ai-studio-app',
    'gemini-app',
    'workspace',
    'sandbox',
  ]);
  if (pkgA && pkgB && pkgA === pkgB && !genericPkgs.has(pkgA)) {
    return true;
  }

  // Same primary token when it's sufficiently distinctive
  if (
    normA.primaryToken &&
    normB.primaryToken &&
    normA.primaryToken.length >= 5 &&
    normA.primaryToken === normB.primaryToken
  ) {
    return true;
  }

  // High token overlap
  const sim = jaccardSimilarity(normA.tokens, normB.tokens);
  if (sim >= 0.65 && Math.min(normA.tokens.length, normB.tokens.length) >= 1) {
    return true;
  }

  // One compact key clearly contains the other (min 7 chars to avoid false positives)
  const shorter = normA.compactKey.length <= normB.compactKey.length ? normA.compactKey : normB.compactKey;
  const longer = normA.compactKey.length <= normB.compactKey.length ? normB.compactKey : normA.compactKey;
  if (shorter.length >= 7 && longer.includes(shorter)) {
    return true;
  }

  return false;
}

function structureDiff(projects) {
  if (projects.length < 2) return [];
  const allEntries = new Set();
  for (const p of projects) {
    for (const item of p.topLevel || []) {
      allEntries.add(item);
    }
  }
  const results = [];
  for (const item of [...allEntries].sort()) {
    const presentIn = projects.filter((p) => (p.topLevel || []).includes(item)).map((p) => p.id);
    if (presentIn.length > 0 && presentIn.length < projects.length) {
      results.push({ entry: item, presentIn });
    }
  }
  return results.slice(0, 20);
}

/**
 * Computes duplicate / related project groups using Union-Find clustering.
 * Marks the newest project by lastModified WITHOUT claiming it is automatically the best.
 */
export function buildDuplicateGroups(projects) {
  const n = projects.length;
  const norms = projects.map((p) => normalizeProjectName(p.name));
  const parent = Array.from({ length: n }, (_, i) => i);

  function find(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }

  function union(a, b) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  }

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (areSimilar(norms[i], norms[j], projects[i], projects[j])) {
        union(i, j);
      }
    }
  }

  const clusters = new Map();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    if (!clusters.has(root)) clusters.set(root, []);
    clusters.get(root).push({ project: projects[i], norm: norms[i] });
  }

  const groups = [];
  const projectToGroup = {};

  for (const items of clusters.values()) {
    if (items.length < 2) continue;

    // Sort newest first inside the group
    items.sort((a, b) => {
      const ta = a.project.lastModified ? Date.parse(a.project.lastModified) : 0;
      const tb = b.project.lastModified ? Date.parse(b.project.lastModified) : 0;
      return tb - ta;
    });

    const newestId = items[0].project.id;
    const labelToken = items[0].norm.primaryToken || items[0].norm.repaired;
    const groupId = `dup-${labelToken.replace(/[^a-z0-9]/gi, '').slice(0, 20)}-${items.length}`;
    const label = labelToken.charAt(0).toUpperCase() + labelToken.slice(1);

    const groupProjects = items.map(({ project }) => ({
      ...project,
      isNewestInGroup: project.id === newestId,
    }));

    const differences = structureDiff(groupProjects);
    const hasGitDifferences = new Set(groupProjects.map((p) => p.git?.lastCommitHash || 'none')).size > 1;
    const hasBranchDifferences = new Set(groupProjects.map((p) => p.git?.branch || 'none')).size > 1;
    const maxFileCount = Math.max(...groupProjects.map((p) => p.fileCount || 0));
    const minFileCount = Math.min(...groupProjects.map((p) => p.fileCount || 0));

    for (const gp of groupProjects) {
      projectToGroup[gp.id] = {
        groupId,
        label,
        count: groupProjects.length,
        isNewestInGroup: gp.isNewestInGroup,
      };
    }

    groups.push({
      id: groupId,
      label,
      count: groupProjects.length,
      newestId,
      newestDate: groupProjects[0].lastModified,
      hasGitDifferences,
      hasBranchDifferences,
      fileCountRange: { min: minFileCount, max: maxFileCount },
      structureDifferences: differences,
      projects: groupProjects,
    });
  }

  groups.sort((a, b) => b.count - a.count || (Date.parse(b.newestDate || 0) - Date.parse(a.newestDate || 0)));

  return { groups, projectToGroup };
}
