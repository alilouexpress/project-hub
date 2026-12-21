async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    data = { error: await res.text() };
  }

  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getProjects: () => request('/api/projects'),
  scan: (payload = {}) =>
    request('/api/scan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMeta: (id, patch) =>
    request(`/api/projects/${encodeURIComponent(id)}/meta`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  runAction: (id, action) =>
    request(`/api/projects/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
  getPreviewStatus: () => request('/api/preview/status'),
  startPreview: (id) =>
    request(`/api/projects/${encodeURIComponent(id)}/preview/start`, {
      method: 'POST',
    }),
  stopPreview: () =>
    request('/api/preview/stop', {
      method: 'POST',
    }),
  captureScreenshot: (id) =>
    request(`/api/projects/${encodeURIComponent(id)}/screenshot`, {
      method: 'POST',
    }),
  updateSettings: (patch) =>
    request('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
};
