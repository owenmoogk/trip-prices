/** The signed-in user: a GitHub account. */
export type Me = {
  id: number;
  login: string;
  name: string | null;
  avatarUrl: string;
};
