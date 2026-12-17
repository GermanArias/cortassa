import { z } from "zod";
// Evitar la detección de eval antes de inicializar los esquemas compartidos.
if (typeof window !== "undefined") z.config({ jitless: true });
