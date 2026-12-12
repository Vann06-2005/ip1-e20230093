// The fields of a user we send back. passwordHash is never sent.
export const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} as const;
