import { z } from 'zod';

export const credentialsSchema = z.object({
  username: z.string().trim().min(1, 'Username may not be empty').max(150),
  password: z.string().min(1, 'Password may not be empty').max(1024),
});
export type Credentials = z.infer<typeof credentialsSchema>;

export type Me = {
  id: number;
  username: string;
};
