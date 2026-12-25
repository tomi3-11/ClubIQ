export async function ShellStart({ target }: { target: "workspace-content" | "public-content" }) {
  const DemoToolbar = process.env.NODE_ENV === "development"
    ? (await import("./demo-session/toolbar")).DemoToolbar : null;
  return (
    <>
      <a className="skip-link" href={`#${target}`}>Skip to content</a>
      {DemoToolbar && <DemoToolbar />}
    </>
  );
}
