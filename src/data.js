import { supabase } from "./supabase.js";

const transactionColumns = "id,user_id,description,amount,type,category,payment,date,created_at";
const pageSize = 500;

function requireClient() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function fetchTransactions(userId) {
  const client = requireClient();
  const transactions = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client
      .from("transactions")
      .select(transactionColumns)
      .eq("user_id", userId)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    transactions.push(...data);
    if (data.length < pageSize) return transactions;
  }
}

export async function fetchBudget(userId, month) {
  const client = requireClient();
  const { data, error } = await client
    .from("monthly_budgets")
    .select("id,user_id,month,amount")
    .eq("user_id", userId)
    .eq("month", month)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function createTransaction(userId, transaction) {
  const client = requireClient();
  const { data, error } = await client
    .from("transactions")
    .insert({ ...transaction, user_id: userId })
    .select(transactionColumns)
    .single();
  if (error) throw error;
  return data;
}

export async function removeTransaction(userId, transactionId) {
  const client = requireClient();
  const { data, error } = await client
    .from("transactions")
    .delete()
    .eq("user_id", userId)
    .eq("id", transactionId)
    .select("id");
  if (error) throw error;
  if (!data.length) throw new Error("The transaction was not found or is no longer available.");
}

export async function saveBudget(userId, month, amount) {
  const client = requireClient();
  const { data, error } = await client
    .from("monthly_budgets")
    .upsert({ user_id: userId, month, amount }, { onConflict: "user_id,month" })
    .select("id,user_id,month,amount")
    .single();
  if (error) throw error;
  return data;
}

const localLiquidCashPrefix = "aura.liquidCash.v1:";

function isMissingTableError(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "").toLowerCase();
  return error?.status === 404 || code === "PGRST205" || code === "42P01" ||
    (message.includes("liquid_cash") && (message.includes("does not exist") || message.includes("schema cache")));
}

function readLocalLiquidCash(userId) {
  try {
    const raw = window.localStorage.getItem(`${localLiquidCashPrefix}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const amount = Number(parsed?.amount);
    if (!Number.isFinite(amount) || amount < 0 || typeof parsed?.updated_at !== "string") return null;
    return { amount, updated_at: parsed.updated_at, source: "local" };
  } catch {
    return null;
  }
}

function writeLocalLiquidCash(userId, amount) {
  const record = { amount: Number(amount), updated_at: new Date().toISOString() };
  try {
    window.localStorage.setItem(`${localLiquidCashPrefix}${userId}`, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors in fallback mode
  }
  return { ...record, source: "local" };
}

export async function fetchLiquidCash(userId) {
  const client = requireClient();
  const { data, error } = await client
    .from("liquid_cash")
    .select("user_id,amount,updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return readLocalLiquidCash(userId);
    throw error;
  }
  if (!data) return null;
  return { amount: Number(data.amount), updated_at: data.updated_at, source: "cloud" };
}

export async function saveLiquidCash(userId, amount) {
  const client = requireClient();
  const numericAmount = Math.round(Number(amount) * 100) / 100;
  const { data, error } = await client
    .from("liquid_cash")
    .upsert(
      { user_id: userId, amount: numericAmount, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    )
    .select("user_id,amount,updated_at")
    .single();
  if (error) {
    if (isMissingTableError(error)) return writeLocalLiquidCash(userId, numericAmount);
    throw error;
  }
  return { amount: Number(data.amount), updated_at: data.updated_at, source: "cloud" };
}
