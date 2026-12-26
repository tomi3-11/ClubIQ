export function applicationsHref({ id, cursor, asMember }: {
  id?: string; cursor?: string; asMember?: boolean;
} = {}) {
  const query = new URLSearchParams();
  if (asMember) query.set("workspace", "member");
  if (cursor) query.set("cursor", cursor);
  return `/account/applications${id ? "/" + id : ""}${query.size ? "?" + query : ""}`;
}

export function profileHref(asMember = false) {
  return asMember ? "/account/profile?workspace=member" : "/account/profile";
}
