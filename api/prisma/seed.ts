import { PrismaClient, Prisma } from '@prisma/client'
import bcrypt from 'bcryptjs'

// Seed idempotente (G11): só upsert com chave fixa. Rodar de novo, a cada subida, não duplica
// nem quebra; o que já existe no banco é mantido como está.
const prisma = new PrismaClient()

async function upsertUser(email: string, name: string, password: string, role: 'admin' | 'agent' | 'customer') {
  return prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name, passwordHash: await bcrypt.hash(password, 10), role },
  })
}

function upsertTicket(id: string, create: Prisma.TicketUncheckedCreateInput) {
  return prisma.ticket.upsert({ where: { id }, update: {}, create: { ...create, id } })
}

async function main() {
  const admin = await upsertUser('admin@balcao.dev', 'Admin', 'Admin@123', 'admin')
  const agent = await upsertUser('agente@balcao.dev', 'Ana Atendente', 'Agente@123', 'agent')
  const customer = await upsertUser('cliente@balcao.dev', 'Carlos Cliente', 'Cliente@123', 'customer')

  await upsertTicket('00000000-0000-4000-8000-000000000001', {
    title: 'Não consigo emitir a segunda via do boleto',
    description: 'Quando clico em segunda via aparece uma tela em branco. Preciso pagar até sexta.',
    customerId: customer.id,
  })

  await upsertTicket('00000000-0000-4000-8000-000000000002', {
    title: 'Erro ao salvar o perfil',
    description: 'Ao alterar o telefone no perfil aparece a mensagem "erro inesperado".',
    status: 'in_progress',
    category: 'technical',
    priority: 'medium',
    triageStatus: 'done',
    customerId: customer.id,
    assigneeId: agent.id,
    replies: {
      create: [{ authorId: agent.id, body: 'Oi, Carlos! Já estamos olhando o problema.' }],
    },
  })

  await upsertTicket('00000000-0000-4000-8000-000000000003', {
    title: 'Dúvida sobre troca de senha',
    description: 'Qual o tamanho mínimo de senha que o sistema aceita?',
    status: 'resolved',
    category: 'account',
    priority: 'low',
    triageStatus: 'done',
    customerId: customer.id,
    assigneeId: agent.id,
    replies: {
      create: [
        { authorId: agent.id, body: 'A senha precisa ter pelo menos 8 caracteres.' },
        { authorId: customer.id, body: 'Obrigado!' },
      ],
    },
  })

  console.log(`seed ok: ${admin.email}, ${agent.email}, ${customer.email}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
