import { LoaderCircle } from "lucide-react";

function Spinner({ styles = "" }) {
  return <LoaderCircle className={styles} />;
}

export default Spinner;
