import { states, type Priority, type Task } from "@/Contract";

const examples: Record<string, [string, Priority, string][]> = {
  UsuarioPrueba1: [
    [
      "Controlar stock de perfumes importados",
      "Alta",
      "Recuento confirmado con depósito.",
    ],
    [
      "Actualizar precios de dermocosmética",
      "Media",
      "Precios verificados en caja.",
    ],
    [
      "Verificar vencimientos de productos",
      "Alta",
      "Se retiraron dos muestras vencidas.",
    ],
    [
      "Organizar exhibidor de fragancias",
      "Baja",
      "Probadores ordenados por familia olfativa.",
    ],
    [
      "Registrar ingreso de productos capilares",
      "Media",
      "Remito cargado y cantidades verificadas.",
    ],
  ],
  UsuarioPrueba2: [
    [
      "Preparar promoción de fragancias",
      "Alta",
      "Descuentos programados para el viernes.",
    ],
    [
      "Revisar pedidos de la tienda online",
      "Media",
      "Pagos confirmados y pedidos enviados a depósito.",
    ],
    [
      "Actualizar catálogo de maquillaje",
      "Media",
      "Se agregaron los nuevos tonos de labial.",
    ],
    [
      "Coordinar entrega de pedidos pendientes",
      "Alta",
      "El transporte confirmó el retiro.",
    ],
    [
      "Renovar cartelería de ofertas",
      "Baja",
      "Carteles colocados en la vidriera.",
    ],
  ],
};

export function* demoTasks() {
  const now = Date.now();
  for (const [owner, rows] of Object.entries(examples)) {
    const pool: Task["status"][] = [...states];
    while (pool.length < rows.length)
      pool.push(states[Math.floor(Math.random() * states.length)]);
    for (const [index, [title, priority, comment]] of rows.entries()) {
      const [status] = pool.splice(Math.floor(Math.random() * pool.length), 1);
      const createdAt = new Date(now - (index + 1) * 86400000).toISOString();
      yield {
        owner,
        task: {
          title,
          priority,
          createdAt,
          status,
          ...(status === "Completada" && { comment }),
        },
      };
    }
  }
}
