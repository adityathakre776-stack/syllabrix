import { redirect } from "next/navigation";

export default function RemovedStudentRoute() {
  redirect("/student/dashboard");
}
