import { describe, expect, it } from 'vitest'
import { StatsService } from './stats-service'
import { TicketRepository } from '../repositories/ticket-repository'

type CountField = Parameters<TicketRepository['countBy']>[0]
type TicketRow = { status: string; category: string | null; priority: string | null }

class FakeTicketCounter implements Pick<TicketRepository, 'countBy'> {
  fields: CountField[] = []

  constructor(private rows: TicketRow[]) {}

  async countBy(field: CountField) {
    this.fields.push(field)
    const counts = new Map<string | null, number>()
    this.rows.forEach((row) => counts.set(row[field], (counts.get(row[field]) ?? 0) + 1))
    return [...counts].map(([value, count]) => ({ value, count }))
  }
}

describe('StatsService', () => {
  it('conta os chamados por status, categoria e prioridade', async () => {
    const repo = new FakeTicketCounter([
      { status: 'open', category: 'billing', priority: 'high' },
      { status: 'open', category: 'technical', priority: 'urgent' },
      { status: 'in_progress', category: 'technical', priority: 'low' },
      { status: 'resolved', category: 'account', priority: 'medium' },
      { status: 'resolved', category: 'other', priority: 'high' },
    ])

    const stats = await new StatsService(repo).get()

    expect(stats).toEqual({
      byStatus: { open: 2, in_progress: 1, resolved: 2 },
      byCategory: { billing: 1, technical: 2, account: 1, other: 1, untriaged: 0 },
      byPriority: { low: 1, medium: 1, high: 2, urgent: 1, untriaged: 0 },
    })
    expect([...repo.fields].sort()).toEqual(['category', 'priority', 'status'])
  })

  it('agrupa categoria e prioridade nulas em untriaged', async () => {
    const repo = new FakeTicketCounter([
      { status: 'open', category: null, priority: null },
      { status: 'open', category: null, priority: null },
      { status: 'open', category: 'billing', priority: null },
      { status: 'in_progress', category: 'technical', priority: 'urgent' },
    ])

    const stats = await new StatsService(repo).get()

    expect(stats.byCategory).toEqual({ billing: 1, technical: 1, account: 0, other: 0, untriaged: 2 })
    expect(stats.byPriority).toEqual({ low: 0, medium: 0, high: 0, urgent: 1, untriaged: 3 })
    expect(stats.byStatus).toEqual({ open: 3, in_progress: 1, resolved: 0 })
  })

  it('devolve todas as chaves zeradas quando não há chamados', async () => {
    const stats = await new StatsService(new FakeTicketCounter([])).get()

    expect(stats).toEqual({
      byStatus: { open: 0, in_progress: 0, resolved: 0 },
      byCategory: { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 },
    })
  })
})
