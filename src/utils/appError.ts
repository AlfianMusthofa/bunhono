export class AppError extends Error {
  constructor(
    public message: string,
    public statusCode: 400 | 401 | 403 | 404 | 409 | 500 = 500,
  ) {
    super(message);
    this.name = "AppError";
  }
}
