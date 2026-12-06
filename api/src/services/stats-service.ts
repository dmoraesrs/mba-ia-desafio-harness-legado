import { TicketRepository } from '../repositories/ticket-repository'

export class StatsService {
  constructor(private tickets: Pick<TicketRepository, 'countBy'>) {}

  async get() {
    const [statusRows, categoryRows, priorityRows] = await Promise.all([
      this.tickets.countBy('status'),
      this.tickets.countBy('category'),
      this.tickets.countBy('priority'),
    ])
    return {
      byStatus: tally(statusRows, { open: 0, in_progress: 0, resolved: 0 }),
      byCategory: tally(categoryRows, { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }),
      byPriority: tally(priorityRows, { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 }),
    }
  }
}

function tally(rows: { value: string | null; count: number }[], initial: Record<string, number>) {
  const result = { ...initial }
  rows.forEach((row) => {
    result[row.value || 'untriaged'] = row.count
  })
  return result
}
