let activeProfileHeaderId = null;

export function setApiProfileId(profileId) {
  activeProfileHeaderId = profileId;
}

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (activeProfileHeaderId) {
    headers.set("x-profile-id", activeProfileHeaderId);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: "include"
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
