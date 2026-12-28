import { Empty, Page } from "@/components/dash/ui";

export default function NotFound() {
  return (
    <Page title="Not found" back={["/client", "Projects"]}>
      <div className="panel"><Empty>This record does not exist, or your login cannot open it.</Empty></div>
    </Page>
  );
}
