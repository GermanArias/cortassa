import "./globals.css";
export const metadata = {
  icons: { icon: "/cortassa.png" },
  title: "Cortassa · Mis tareas",
  description: "Gestión personal de tareas de Cortassa Perfumerías",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR">
      <body>{children}</body>
    </html>
  );
}
