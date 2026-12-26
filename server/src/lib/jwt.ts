import jwt from 'jsonwebtoken';

const SECRET = process.env.JWT_SECRET || 'krikbuzz-secret-change-in-prod';
const EXPIRES = process.env.JWT_EXPIRES || '7d';

export interface JwtPayload {
  userId: string;
  role: string;
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, SECRET, { expiresIn: EXPIRES } as jwt.SignOptions);
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, SECRET) as JwtPayload;
}
