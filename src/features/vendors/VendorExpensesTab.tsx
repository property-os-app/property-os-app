import { useState } from "react";
import { useNavigate } from "react-router";
import { Caption } from "@/components/atoms";
import { ListCard } from "@/components/molecules";
import { CardList, DataTable, Pagination, type Column } from "@/components/organisms";
import { errorText } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { plural } from "@/lib/labels";
import { useIsMobile } from "@/lib/useIsMobile";
import { useAuth } from "@/features/auth/authContext";
import { ExpenseAmount, ExpenseStatusBadges } from "@/features/expenses/ExpenseParts";
import { propertyLine } from "@/features/expenses/expenseText";
import { useExpenses } from "@/features/expenses/hooks";
import { expensePath, type ExpensePageState } from "@/features/expenses/origin";
import { VENDOR_EXPENSES_PAGE_SIZE as PAGE_SIZE, vendorExpenseQuery } from "@/features/vendors/hooks";
import type { Expense } from "@/types/expense";
import type { Vendor } from "@/types/vendor";

/**
 * The vendor page's Expenses tab: GET /expenses?vendorId= (all time, voided included), 10 per page. A manager only sees those on
 * assigned properties. A row opens /expenses/:id with from "vendor", so its Back returns to this tab.
 */
export function VendorExpensesTab({ vendor }: { vendor: Vendor }) {
  const { me } = useAuth();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [page, setPage] = useState(1);
  const list = useExpenses(vendorExpenseQuery(vendor.id, page));
  const isManager = me?.role === "PROPERTY_MANAGER";

  // The expense page; its Back returns here (/vendors/<id>?tab=expenses).
  const open = (e: Expense) => void navigate(expensePath(e.id), { state: { from: "vendor", vendor: { id: vendor.id, name: vendor.name } } satisfies ExpensePageState });

  const state = list.isPending ? "loading" : list.isError ? "error" : list.data.items.length === 0 ? "empty" : "ideal";
  const rows = list.data?.items ?? [];
  const empty = { title: "No expenses yet", description: isManager ? "No expense on your properties uses this vendor." : "No expense uses this vendor." };
  const error = { title: "Couldn't load the expenses", description: list.isError ? errorText(list.error) : undefined, onRetry: () => void list.refetch() };
  const totalPages = list.data?.totalPages ?? 0;
  const footer =
    totalPages > 1 ? (
      <Pagination
        page={page}
        pageCount={totalPages}
        onPageChange={setPage}
        summary={`${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, list.data!.totalItems)} of ${list.data!.totalItems}`}
      />
    ) : undefined;

  const columns: Column<Expense>[] = [
    { key: "date", header: "Date", cell: (e) => <span className="whitespace-nowrap">{formatDate(e.date)}</span> },
    {
      key: "description",
      header: "Description",
      cell: (e) => (
        <div className="min-w-0">
          <div className="truncate font-semibold">{e.description}</div>
          <Caption className="block truncate">{propertyLine(e)}</Caption>
        </div>
      ),
    },
    { key: "amount", header: "Amount", align: "right", cell: (e) => <ExpenseAmount expense={e} /> },
    { key: "status", header: "Status", cell: (e) => <ExpenseStatusBadges expense={e} /> },
  ];

  return (
    <div className="flex flex-col gap-3">
      {list.data && list.data.totalItems > 0 && (
        <Caption>
          {plural(list.data.totalItems, "expense")}
          {isManager ? " on your properties" : ""}, newest first. Voided ones are included.
        </Caption>
      )}
      {isMobile ? (
        <CardList
          rows={rows}
          rowKey={(e) => e.id}
          caption="Expenses"
          state={state}
          empty={empty}
          error={error}
          footer={footer}
          renderCard={(e) => (
            <ListCard
              onOpen={() => open(e)}
              openLabel={`Open ${e.expenseNumber}`}
              title={e.description}
              subtitle={`${formatDate(e.date)} · ${propertyLine(e)}`}
              badge={<ExpenseStatusBadges expense={e} />}
              amount={{ label: "Amount", value: <ExpenseAmount expense={e} /> }}
              muted={e.voided}
            />
          )}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(e) => e.id}
          onRowClick={open}
          density="compact"
          caption="Expenses"
          state={state}
          empty={empty}
          error={error}
          footer={footer}
        />
      )}
    </div>
  );
}
