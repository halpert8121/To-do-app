// Dates are stored as text like "2027-01-31", which also sorts in date order.
function getToday() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function formatDate(date) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function DueDate({ date }) {
  const today = getToday()
  if (date < today) return <span className="badge overdue">Overdue: {formatDate(date)}</span>
  if (date === today) return <span className="badge due-today">Due today</span>
  return <span className="badge">Due {formatDate(date)}</span>
}

export default DueDate
