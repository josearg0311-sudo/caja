export class Falla extends Error { constructor(status, mensaje) { super(mensaje); this.status = status; } }
