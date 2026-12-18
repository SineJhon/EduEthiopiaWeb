import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";
import { StudentManagementDetail } from "@/components/admin/student-management-detail";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export default async function StudentDetailsPage({params}:{params:Promise<{id:string}>}){const [{id},admin]=await Promise.all([params,requireAdmin()]);if(!UUID.test(id))notFound();const [{data,error},{data:universityRows,error:uniError}]=await Promise.all([platformRpc(admin.supabase).rpc("admin_student_management_detail",{p_student_id:id}),admin.supabase.from("universities").select("id,name").order("name")]);if(error)throw new Error("Student details are temporarily unavailable.");if(uniError)throw new Error("University list is temporarily unavailable.");if(!data)notFound();return <StudentManagementDetail student={rpcObject(data)} universities={universityRows}/>;}
