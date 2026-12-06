import { AttachmentService } from './attachment-service'
import { AuthService } from './auth-service'
import { HealthService } from './health-service'
import { StatsService } from './stats-service'
import { SuggestionService } from './suggestion-service'
import { TicketService } from './ticket-service'

// O que a camada http recebe da raiz de composição (src/composition.ts).
export type AppServices = {
  auth: AuthService
  tickets: TicketService
  attachments: AttachmentService
  stats: StatsService
  health: HealthService
  suggestions: SuggestionService
}
