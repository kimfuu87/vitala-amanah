export type Filter = { column: string; op: "eq" | "is" | "not" | "in"; value: unknown };
export type Query = {
  kind: "table"; table: string; action: "select" | "insert" | "update" | "delete" | "upsert";
  fields: string; filters: Filter[]; order?: { column: string; ascending?: boolean }; limit?: number;
  cardinality?: "single" | "maybeSingle"; payload?: Record<string, unknown>; conflict?: string;
};
export type Command = Query | { kind: "rpc"; operation: string; payload: Record<string, unknown> };
export type Result = { data: any; error: { code: string; message: string } | null };
export type Transport = (command: Command) => Promise<Result>;

export class QueryBuilder implements PromiseLike<Result> {
  private state: Query;
  constructor(private transport: Transport, table: string) {
    this.state = { kind: "table", table, action: "select", fields: "*", filters: [] };
  }
  select(fields = "*") { this.state.fields = fields; return this; }
  insert(payload: Record<string, unknown>) { return this.write("insert", payload); }
  update(payload: Record<string, unknown>) { return this.write("update", payload); }
  upsert(payload: Record<string, unknown>, options?: { onConflict?: string }) {
    this.state.conflict = options?.onConflict;
    return this.write("upsert", payload);
  }
  delete() { this.state.action = "delete"; return this; }
  private write(action: Query["action"], payload: Record<string, unknown>) { Object.assign(this.state, { action, payload }); return this; }
  private filter(op: Filter["op"], column: string, value: unknown) { this.state.filters.push({ op, column, value }); return this; }
  eq(column: string, value: unknown) { return this.filter("eq", column, value); }
  is(column: string, value: null | boolean) { return this.filter("is", column, value); }
  not(column: string, operation: "is", value: null) { return this.filter("not", column, value); }
  in(column: string, value: string[]) { return this.filter("in", column, value); }
  order(column: string, options?: { ascending?: boolean }) {
    this.state.order = { column, ascending: options?.ascending }; return this;
  }
  limit(limit: number) { this.state.limit = limit; return this; }
  single() { this.state.cardinality = "single"; return this; }
  maybeSingle() { this.state.cardinality = "maybeSingle"; return this; }
  then<F = Result, R = never>(fulfilled?: ((value: Result) => F | PromiseLike<F>) | null, rejected?: ((reason: unknown) => R | PromiseLike<R>) | null) {
    return this.transport(this.state).then(fulfilled, rejected);
  }
}

export function clientFor(transport: Transport) {
  return {
    from(table: string) { return new QueryBuilder(transport, table); },
    rpc(operation: string, payload: Record<string, unknown> = {}) { return transport({ kind: "rpc", operation, payload }); },
  };
}
