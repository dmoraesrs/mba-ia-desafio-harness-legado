// Erro de regra de negócio com o status HTTP e o código que a API devolve.
// Fica no domínio para que services/ não dependam de http/ (G6); o http/errors.ts só o traduz.
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}
