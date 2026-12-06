import { HealthRepository } from '../repositories/health-repository'

export class HealthService {
  constructor(private db: HealthRepository) {}

  checkDatabase() {
    return this.db.ping()
  }
}
