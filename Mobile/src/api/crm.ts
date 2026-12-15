import { apiGet, apiResponse, apiSend } from '@/lib/api';

export interface CrmAccess {
  scope: 'Organization' | 'Branch' | 'Team' | 'Own';
  ready: boolean;
  message?: string | null;
  configured: boolean;
  canSelfLink: boolean;
  botUrl?: string | null;
}

export interface CrmStatus {
  configured: boolean;
  connected: boolean;
  keyName?: string | null;
  latencyMs?: number | null;
  error?: string | null;
}

export type CrmGroupStatus = 'Started' | 'Finished' | 'Preparing';

export interface CrmGroup {
  id: number;
  name: string;
  course: { id: number; name: string };
  branch: { id: number; name: string };
  startsOn: string;
  finishesOn: string;
  enrolledStudents: number;
  requiredStudents: number;
  currentMentors: string[];
}

export interface CrmStudentOverall {
  studentId: number;
  fullName: string;
  averageTotal?: number | null;
  zone?: string | null;
  weeks: number;
  attended: number;
  absent: number;
  late: number;
}

export interface CrmPeriod {
  week: number;
  label: string;
  isComplete: boolean;
  from: string;
  to: string;
  summary: { students: number; averageTotal?: number | null; passed: number; support: number; risk: number; attendanceRate?: number | null };
  students: { studentId: number; fullName: string; total: number; attended: number; absent: number; zone: string }[];
}

export interface CrmGroupPreview {
  group: CrmGroup;
  mentors: { id: number; fullName: string; role: string; from: string; to?: string | null }[];
  periods: CrmPeriod[];
  overall: { averageTotal?: number | null; passed: number; support: number; risk: number; attendanceRate?: number | null; studentResults: CrmStudentOverall[] };
  journalUnavailable?: string | null;
}

export const getCrmAccess = () => apiGet<CrmAccess>('/api/v1/integrations/crm/access');
export const getCrmStatus = () => apiGet<CrmStatus>('/api/v1/integrations/crm/status');
export const getCrmGroups = async (status: CrmGroupStatus) =>
  (await apiGet<{ groups: CrmGroup[] }>(`/api/v1/integrations/crm/groups?status=${status}`)).groups;
export const getCrmGroup = (id: number) => apiGet<CrmGroupPreview>(`/api/v1/integrations/crm/groups/${id}`);

export interface CrmReportListItem {
  id: string;
  crmGroupId: number;
  groupName: string;
  courseName: string;
  week: number;
  periodLabel: string;
  status: 'Draft' | 'Sent';
  authorName: string;
}

export interface CrmReport extends CrmReportListItem {
  canEdit: boolean;
  conclusions: string;
  dataChanged: boolean;
  period: CrmPeriod;
  previousPeriod?: CrmPeriod | null;
}

export interface CrmReportState {
  report?: CrmReport | null;
  canCreate: boolean;
  cannotCreate?: string | null;
  blocked?: string | null;
  aiAvailable: boolean;
  aiError?: string | null;
}

const crm = '/api/v1/integrations/crm';
const reportPath = (group: number, week: number) => `${crm}/groups/${group}/weeks/${week}/report`;
export const getCrmReportState = (group: number, week: number) => apiGet<CrmReportState>(reportPath(group, week));
export const listCrmReports = async () => (await apiGet<{ reports: CrmReportListItem[] }>(`${crm}/reports`)).reports;
export const getCrmReport = (id: string) => apiGet<CrmReport>(`${crm}/reports/${encodeURIComponent(id)}`);
export const saveCrmReport = (group: number, week: number, conclusions: string) =>
  apiSend<CrmReportState>('PUT', reportPath(group, week), { conclusions });
export const changeCrmReport = (group: number, week: number, action: 'create' | 'redraft' | 'refresh' | 'send') =>
  apiSend<CrmReportState>('POST', reportPath(group, week) + (action === 'create' ? '' : `/${action}`));
export const getCrmReportPdf = (id: string) =>
  apiResponse(`${crm}/reports/${encodeURIComponent(id)}/pdf`, { headers: { Accept: 'application/pdf' } });

export interface CrmMentorLink {
  crmMentorId: number;
  fullName: string;
  branch?: string | null;
  linkedUserId?: string | null;
  linkedUserName?: string | null;
  suggestedUserId?: string | null;
}

export interface CrmBranchLink {
  crmBranchId: number;
  name: string;
  linkedBranchId?: string | null;
  linkedBranchName?: string | null;
  suggestedBranchId?: string | null;
}

export interface CrmLinks {
  mentors: CrmMentorLink[];
  branches: CrmBranchLink[];
  users: { id: string; fullName: string; branch?: string | null; crmMentorId?: number | null }[];
  mentoraBranches: { id: string; name: string; crmBranchId?: number | null }[];
}

export const getCrmLinks = () => apiGet<CrmLinks>(`${crm}/links`);
export const linkCrmMentor = (id: number, userId: string | null) => apiSend<void>('PUT', `${crm}/links/mentors/${id}`, { userId });
export const linkCrmBranch = (id: number, branchId: string | null) => apiSend<void>('PUT', `${crm}/links/branches/${id}`, { branchId });
