import { AgGridSSRTable } from "~/components/General/Table/AgGridSSRM";
import AdvancedTable from "~/components/General/Table/AgGridSSRMAdvanced";
import { useServerSideDataSource } from "~/lib/table/useServerSideDataSource";

export default function ServerSideTable() {
  return <AgGridSSRTable useDataSource={useServerSideDataSource} />;
}

export function AdvancedServerSideTable() {
  return <AdvancedTable useDataSource={useServerSideDataSource} />;
}
