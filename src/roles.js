// The database enforces roles. These only decide which buttons to show.
export function getRole(board, userId) {
  if (board.user_id === userId) return 'owner'
  return board.board_members.find((member) => member.user_id === userId)?.role ?? 'viewer'
}

export function canEditCards(role) {
  return role === 'owner' || role === 'editor'
}
