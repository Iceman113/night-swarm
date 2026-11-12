import type { Db } from './db';
import type { Clock } from './repositories';

/** Everything the routes need; tests build one with an in-memory DB. */
export interface AppContext {
  db: Db;
  jwtSecret: string;
  /** bcrypt cost; tests use a low value to stay fast. */
  bcryptRounds: number;
  clock: Clock;
}
