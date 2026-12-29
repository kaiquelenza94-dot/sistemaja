"use client";
import { useState } from "react";

/** Campo de senha com botão de mostrar, para não errar digitando no celular. */
export default function PasswordInput({ name, minLength, autoComplete }: { name: string; minLength: number; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input name={name} type={show ? "text" : "password"} required minLength={minLength} autoComplete={autoComplete} autoCapitalize="none" className="input pr-20" />
      <button type="button" onClick={() => setShow(!show)} className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-slate-500">{show ? "Esconder" : "Mostrar"}</button>
    </div>
  );
}
