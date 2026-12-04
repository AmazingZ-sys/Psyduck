"use client";

import type {
  BaseRecord,
  CreateParams,
  CustomParams,
  DataProvider,
  DeleteOneParams,
  GetListParams,
  GetOneParams,
  LogicalFilter,
  UpdateParams,
} from "@refinedev/core";
import { adminFetchJson, etagFromVersion } from "../lib/admin-api";

const SINGLETON_RESOURCES = new Set(["profile", "settings", "dashboard"]);

function isLogicalFilter(filter: unknown): filter is LogicalFilter {
  return Boolean(filter && typeof filter === "object" && "field" in filter);
}

export const adminDataProvider: DataProvider = {
  getApiUrl: () => "/api/v1/admin",

  async getList<TData extends BaseRecord = BaseRecord>({
    resource,
    pagination,
    sorters,
    filters,
    meta,
  }: GetListParams) {
    const params = new URLSearchParams();

    if (pagination && pagination.mode !== "off") {
      if (pagination.currentPage) {
        params.set("page", String(pagination.currentPage));
      }
      if (pagination.pageSize) {
        params.set("pageSize", String(pagination.pageSize));
      }
    }

    const firstSorter = sorters?.[0];
    if (firstSorter?.field) {
      params.set("sort", firstSorter.field);
      params.set("order", firstSorter.order);
    }

    if (filters) {
      for (const filter of filters) {
        if (!isLogicalFilter(filter)) continue;
        const { field, value } = filter;
        if (value === undefined || value === null || value === "") continue;
        params.set(field, String(value));
      }
    }

    if (meta?.query && typeof meta.query === "object") {
      for (const [key, value] of Object.entries(meta.query as Record<string, unknown>)) {
        if (value !== undefined && value !== null && value !== "") {
          params.set(key, String(value));
        }
      }
    }

    const queryString = params.toString();
    const url = `/api/v1/admin/${resource}${queryString ? `?${queryString}` : ""}`;
    const result = await adminFetchJson<TData[]>(url);

    return {
      data: Array.isArray(result.data) ? result.data : [],
      total: result.pagination?.total ?? (Array.isArray(result.data) ? result.data.length : 0),
    };
  },

  async getOne<TData extends BaseRecord = BaseRecord>({ resource, id }: GetOneParams) {
    const url = SINGLETON_RESOURCES.has(resource)
      ? `/api/v1/admin/${resource}`
      : `/api/v1/admin/${resource}/${encodeURIComponent(String(id))}`;
    const result = await adminFetchJson<TData>(url);
    return {
      data: {
        ...result.data,
        ...(result.etag ? { __etag: result.etag } : {}),
      } as TData,
    };
  },

  async create<TData extends BaseRecord = BaseRecord, TVariables = Record<string, unknown>>({
    resource,
    variables,
  }: CreateParams<TVariables>) {
    const result = await adminFetchJson<TData>(`/api/v1/admin/${resource}`, {
      method: "POST",
      body: variables,
    });
    return {
      data: {
        ...result.data,
        ...(result.etag ? { __etag: result.etag } : {}),
      } as TData,
    };
  },

  async update<TData extends BaseRecord = BaseRecord, TVariables = Record<string, unknown>>({
    resource,
    id,
    variables,
    meta,
  }: UpdateParams<TVariables>) {
    const url = SINGLETON_RESOURCES.has(resource)
      ? `/api/v1/admin/${resource}`
      : `/api/v1/admin/${resource}/${encodeURIComponent(String(id))}`;

    const etag = etagFromVersion(
      typeof meta?.version === "number" ? meta.version : undefined,
      typeof meta?.etag === "string" ? meta.etag : undefined,
    );

    const result = await adminFetchJson<TData>(url, {
      method: "PATCH",
      body: variables,
      etag,
    });

    return {
      data: {
        ...result.data,
        ...(result.etag ? { __etag: result.etag } : {}),
      } as TData,
    };
  },

  async deleteOne<TData extends BaseRecord = BaseRecord, TVariables = Record<string, unknown>>({
    resource,
    id,
    meta,
  }: DeleteOneParams<TVariables>) {
    const etag = etagFromVersion(
      typeof meta?.version === "number" ? meta.version : undefined,
      typeof meta?.etag === "string" ? meta.etag : undefined,
    );

    await adminFetchJson<void>(`/api/v1/admin/${resource}/${encodeURIComponent(String(id))}`, {
      method: "DELETE",
      etag,
    });

    return { data: { id } as unknown as TData };
  },

  async custom<TData extends BaseRecord = BaseRecord, TQuery = unknown, TPayload = unknown>({
    url,
    method,
    payload,
    headers,
    meta,
  }: CustomParams<TQuery, TPayload>) {
    const fullUrl = url.startsWith("/api/")
      ? url
      : `/api/v1/admin${url.startsWith("/") ? url : `/${url}`}`;
    const etag = etagFromVersion(
      typeof meta?.version === "number" ? meta.version : undefined,
      typeof meta?.etag === "string" ? meta.etag : undefined,
    );

    const result = await adminFetchJson<TData>(fullUrl, {
      method: method.toUpperCase(),
      body: payload,
      etag,
      headers: headers as Record<string, string> | undefined,
    });

    return {
      data: result.data,
    };
  },
};
