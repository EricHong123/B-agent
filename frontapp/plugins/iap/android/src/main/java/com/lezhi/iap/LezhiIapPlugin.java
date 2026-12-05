package com.lezhi.iap;

import android.app.Activity;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Google Play 应用内购买插件（PRD P06 订阅与账单的原生通道）。
 *
 * SKU 规划（Play Console 配置，与 H5 Subscription.vue 对齐）：
 *   lezhi_member_month   会员月卡（SUBS）
 *   lezhi_member_quarter 会员季卡（SUBS）
 *   lezhi_member_year    会员年卡（SUBS）
 *
 * ⚠️ 生产红线（TODO，上线前必须完成）：
 * 1. 服务端验签：purchase token 必须上报后端，经 Google RTDN / 采购验证后
 *    由服务端发放/续期会员权益（对齐 Unity 蓝图 §7 服务端权威原则）——
 *    客户端 purchased 状态仅作 UI 展示，不得直接开通权益；
 * 2. 自动续费规则、退款、价格变动走 Play 控制台与后端对账；
 * 3. 儿童端不得出现任何支付入口（合规红线），本插件仅家长端调用。
 */
@CapacitorPlugin(name = "LezhiIap")
public class LezhiIapPlugin extends Plugin implements PurchasesUpdatedListener {

    private BillingClient client;
    private final List<ProductDetails> productCache = Collections.synchronizedList(new ArrayList<>());
    private PluginCall pendingPurchaseCall;

    private BillingClient billingClient() {
        if (client == null) {
            client = BillingClient.newBuilder(getContext())
                    .setListener(this)
                    .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                    .build();
        }
        return client;
    }

    // ------------------------------------------------------------------
    // JS API
    // ------------------------------------------------------------------

    /** 设备是否具备计费能力（GMS/Play 商店可用）。 */
    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject out = new JSObject();
        boolean ok = billingClient().isReady();
        out.put("available", ok);
        out.put("reason", ok ? "" : "billing client not connected");
        if (!ok) {
            billingClient().startConnection(new BillingClientStateListener() {
                @Override public void onBillingSetupFinished(BillingResult result) {
                    JSObject ev = new JSObject();
                    ev.put("type", "connection");
                    ev.put("code", result.getResponseCode());
                    notifyListeners("iapEvent", ev);
                }
                @Override public void onBillingServiceDisconnected() { }
            });
        }
        call.resolve(out);
    }

    /** 查询商品（ids 逗号分隔或数组；按 SUBS/INAPP 自动分流）。 */
    @PluginMethod
    public void getProducts(PluginCall call) {
        JSArray ids = call.getArray("ids", new JSArray());
        List<QueryProductDetailsParams.Product> list = new ArrayList<>();
        for (int i = 0; i < ids.length(); i++) {
            String id = ids.getString(i);
            String type = id.contains("member") ? BillingClient.ProductType.SUBS : BillingClient.ProductType.INAPP;
            list.add(QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(id)
                    .setProductType(type)
                    .build());
        }
        if (list.isEmpty()) {
            call.reject("ids required");
            return;
        }
        billingClient().queryProductDetailsAsync(
                QueryProductDetailsParams.newBuilder().setProductList(list).build(),
                (result, details) -> {
                    if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                        call.reject("query failed: " + result.getDebugMessage());
                        return;
                    }
                    synchronized (productCache) {
                        productCache.clear();
                        productCache.addAll(details);
                    }
                    JSArray out = new JSArray();
                    for (ProductDetails pd : details) {
                        JSObject item = new JSObject();
                        item.put("id", pd.getProductId());
                        item.put("title", pd.getTitle());
                        item.put("description", pd.getDescription());
                        // 订阅取第一个基础方案价格；买断取一口价
                        if (pd.getSubscriptionOfferDetails() != null && !pd.getSubscriptionOfferDetails().isEmpty()) {
                            ProductDetails.SubscriptionOfferDetails offer = pd.getSubscriptionOfferDetails().get(0);
                            item.put("price", offer.getPricingPhases().getPricingPhaseList().isEmpty()
                                    ? "" : offer.getPricingPhases().getPricingPhaseList().get(0).getFormatted());
                            item.put("currency", offer.getPricingPhases().getPricingPhaseList().isEmpty()
                                    ? "" : offer.getPricingPhases().getPricingPhaseList().get(0).getPriceCurrencyCode());
                        } else if (pd.getOneTimePurchaseOfferDetails() != null) {
                            item.put("price", pd.getOneTimePurchaseOfferDetails().getFormattedPrice());
                            item.put("currency", pd.getOneTimePurchaseOfferDetails().getPriceCurrencyCode());
                        }
                        out.put(item);
                    }
                    JSObject res = new JSObject();
                    res.put("products", out);
                    call.resolve(res);
                });
    }

    /** 发起购买。purchased 只代表 Play 侧完成；权益发放必须等服务端验签（见类头 TODO 1）。 */
    @PluginMethod
    public void purchase(PluginCall call) {
        String productId = call.getString("productId");
        if (productId == null || productId.isEmpty()) {
            call.reject("productId required");
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("no activity");
            return;
        }
        synchronized (productCache) {
            for (ProductDetails pd : productCache) {
                if (productId.equals(pd.getProductId())) {
                    pendingPurchaseCall = call;
                    BillingFlowParams flow = BillingFlowParams.newBuilder()
                            .setProductDetailsParamsList(Collections.singletonList(
                                    BillingFlowParams.ProductDetailsParams.newBuilder()
                                            .setProductDetails(pd)
                                            .build()))
                            .build();
                    int rc = billingClient().launchBillingFlow(activity, flow);
                    if (rc != BillingClient.BillingResponseCode.OK) {
                        pendingPurchaseCall = null;
                        call.reject("launchBillingFlow failed: " + rc);
                    }
                    return;
                }
            }
        }
        call.reject("product not found; call getProducts first: " + productId);
    }

    /** 查询本机已购（含未过期订阅），用于恢复购买/状态同步。 */
    @PluginMethod
    public void queryPurchases(PluginCall call) {
        queryType(call, BillingClient.ProductType.SUBS);
        queryType(call, BillingClient.ProductType.INAPP);
    }

    private void queryType(PluginCall call, String type) {
        billingClient().queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(type).build(),
                (result, purchases) -> {
                    JSArray out = new JSArray();
                    for (Purchase p : purchases) {
                        JSObject item = new JSObject();
                        item.put("productId", p.getProducts().isEmpty() ? "" : p.getProducts().get(0));
                        item.put("orderId", p.getOrderId());
                        item.put("purchaseTime", p.getPurchaseTime());
                        item.put("purchaseState", p.getPurchaseState());
                        item.put("acknowledged", p.isAcknowledged());
                        out.put(item);
                    }
                    // 合并两类结果后一次性 resolve（简化：各自到达即推送事件）
                    JSObject ev = new JSObject();
                    ev.put("type", "purchases");
                    ev.put("productType", type);
                    ev.put("purchases", out);
                    notifyListeners("iapEvent", ev);
                });
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    // ------------------------------------------------------------------
    // PurchasesUpdatedListener
    // ------------------------------------------------------------------

    @Override
    public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        int code = result.getResponseCode();
        JSObject out = new JSObject();
        PluginCall call = pendingPurchaseCall;
        pendingPurchaseCall = null;

        if (code == BillingClient.BillingResponseCode_OK && purchases != null && !purchases.isEmpty()) {
            Purchase p = purchases.get(0);
            out.put("status", p.getPurchaseState() == Purchase.PurchaseState.PENDING ? "pending" : "purchased");
            out.put("productId", p.getProducts().isEmpty() ? "" : p.getProducts().get(0));
            out.put("orderId", p.getOrderId());
            out.put("purchaseToken", p.getPurchaseToken()); // 上报服务端验签用（TODO 1）
            out.put("purchaseTime", p.getPurchaseTime());
            if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED && !p.isAcknowledged()) {
                // 96h 内未确认会被 Play 退款——立即确认
                billingClient().acknowledgePurchase(
                        com.android.billingclient.api.AcknowledgePurchaseParams.newBuilder()
                                .setPurchaseToken(p.getPurchaseToken()).build(),
                        billingResult -> { });
            }
        } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            out.put("status", "cancelled");
        } else {
            out.put("status", "error");
            out.put("message", result.getDebugMessage());
        }
        notifyListeners("purchaseUpdated", out);
        if (call != null) call.resolve(out);
    }
}