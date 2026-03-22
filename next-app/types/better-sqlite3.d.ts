declare module 'better-sqlite3' {
  type Params = Record<string, unknown> | unknown[] | unknown

  interface Statement {
    all(params?: Params): any[]
    get(params?: Params): any
    run(params?: Params): { changes: number; lastInsertRowid: number | bigint }
  }

  class Database {
    constructor(filename: string, options?: { readonly?: boolean })
    prepare(sql: string): Statement
    pragma(sql: string): unknown
    exec(sql: string): unknown
  }

  export default Database
}
