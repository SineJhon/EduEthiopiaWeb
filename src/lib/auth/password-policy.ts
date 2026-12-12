const specialCharacters = "!@#$%^&*()_+-=[]{};:'\"\\|<>?,./`~";

export function meetsStudentPasswordPolicy(password: string): boolean {
  return password.length >= 8
    && password.length <= 128
    && /\d/.test(password)
    && [...password].some((character) => specialCharacters.includes(character));
}
