// Raiz de composição: liga repositórios, integrações e serviços. A camada http só recebe os
// serviços prontos (G4), e os serviços só recebem dependências (G6).
import { env } from './config/env'
import { classifyTicket, suggestReply } from './integrations/ai-client'
import { attachmentRepository } from './repositories/attachment-repository'
import { healthRepository } from './repositories/health-repository'
import { replyRepository } from './repositories/reply-repository'
import { ticketRepository } from './repositories/ticket-repository'
import { userRepository } from './repositories/user-repository'
import { AppServices } from './services/app-services'
import { AttachmentService } from './services/attachment-service'
import { AuthService } from './services/auth-service'
import { HealthService } from './services/health-service'
import { StatsService } from './services/stats-service'
import { SuggestionService } from './services/suggestion-service'
import { TicketService } from './services/ticket-service'
import { TriageService } from './services/triage-service'

export function buildServices(): AppServices {
  const tickets = new TicketService(ticketRepository, replyRepository)
  return {
    auth: new AuthService(userRepository),
    tickets,
    attachments: new AttachmentService(attachmentRepository, tickets, env.UPLOAD_DIR),
    stats: new StatsService(ticketRepository),
    health: new HealthService(healthRepository),
    suggestions: new SuggestionService(tickets, userRepository, suggestReply),
  }
}

export function buildTriageService() {
  return new TriageService(ticketRepository, classifyTicket)
}
