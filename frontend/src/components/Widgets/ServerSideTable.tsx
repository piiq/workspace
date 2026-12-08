import AdvancedTable from "~/components/General/Table/AdvancedServerSideTableView";
import { ServerSideTableView } from "~/components/General/Table/ServerSideTableView";
import { useServerSideDataSource } from "~/lib/table/useServerSideDataSource";

export default function ServerSideTable() {
  return <ServerSideTableView useDataSource={useServerSideDataSource} />;
}

export function AdvancedServerSideTable() {
  return <AdvancedTable useDataSource={useServerSideDataSource} />;
}
