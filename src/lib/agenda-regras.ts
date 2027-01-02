import { isStudio } from "@/lib/estudio";
import { isNutri } from "@/lib/nutricao";
import { isClinic } from "@/lib/clinica";
import { isPet } from "@/lib/petshop";
import { isFood } from "@/lib/restaurante";
import { isShop } from "@/lib/comercio";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";

/** Nichos em que o cliente final pode marcar horário sem criar conta (os que usam a agenda comum). */
export const guestCanBook = (niche: string) =>
  niche !== "musculacao" && ![isNutri, isClinic, isPet, isFood, isLaw, isRealty, isShop].some((f) => f(niche));

/** Nichos em que a equipe cadastra cliente pela agenda. No estúdio isso é na tela de alunos. */
export const canSaveClients = (niche: string) => guestCanBook(niche) && !isStudio(niche);
