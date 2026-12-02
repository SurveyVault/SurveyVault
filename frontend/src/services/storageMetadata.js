export function fileMetadata(role, clientId, uploaderUid) {
  return {
    customMetadata: {
      uploaded_by: role,
      uploaded_by_uid: String(uploaderUid || ''),
      client_id: String(clientId || ''),
    },
  };
}
