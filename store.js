
/* store.js (COMPATIBLE VERSION)
   Works with:
   - index.html
   - productdetails.html
   - checkout.html
   - admin.html

   Provides:
   cart: getCart, cartCount, cartTotal, addToCart, updateCartQty, removeFromCart, clearCart
   orders: createOrder, getOrders, updateOrderStatus, deleteOrder
   ui: money, statusText, statusBadgeClass
*/

(function () {
  "use strict";

  // ------------ Keys ------------
  const CART_KEY = "panjjabhi_cart";
  const ORDERS_KEY = "panjjabhi_orders";

  // ------------ Helpers ------------
  function safeParse(raw, fallback) {
    try {
      const v = JSON.parse(raw);
      return v ?? fallback;
    } catch {
      return fallback;
    }
  }

  function readLS(key, fallback) {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return safeParse(raw, fallback);
  }

  function writeLS(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function nowBD() {
    const d = new Date();
    return {
      date: d.toLocaleDateString("bn-BD"),
      time: d.toLocaleTimeString("bn-BD"),
      iso: d.toISOString(),
    };
  }

  // format: ৳ 1,234
  function money(amount) {
    const n = Number(amount) || 0;
    try {
      return "৳ " + n.toLocaleString("bn-BD");
    } catch {
      return "৳ " + n;
    }
  }

  function generateOrderId() {
    // PAN-XXXXXX
    const n = Date.now().toString();
    return "PAN-" + n.slice(-6);
  }

  // ------------ CART (quantity based) ------------
  function getCart() {
    const cart = readLS(CART_KEY, []);
    return Array.isArray(cart) ? cart : [];
  }

  function saveCart(cart) {
    writeLS(CART_KEY, cart);
    window.dispatchEvent(new CustomEvent("cart:updated"));
  }

  function cartCount() {
    return getCart().reduce((s, it) => s + (Number(it.quantity) || 0), 0);
  }

  function cartTotal() {
    return getCart().reduce((s, it) => {
      const q = Number(it.quantity) || 0;
      const p = Number(it.price) || 0;
      return s + q * p;
    }, 0);
  }

  // addToCart(productObj, qty)
  // productObj can contain size/color inside (your productdetails does that)
  function addToCart(productObj, qty = 1) {
    const p = productObj || {};
    const id = Number(p.id);
    if (!id) return false;

    const q = Math.max(1, parseInt(qty, 10) || 1);

    const cart = getCart();

    // If same product id + same size + same color => merge
    const size = (p.size || "").toString();
    const color = (p.color || "").toString();

    const found = cart.find(
      (x) => x.id === id && (x.size || "") === size && (x.color || "") === color
    );

    if (found) {
      found.quantity = (Number(found.quantity) || 0) + q;
    } else {
      cart.push({
        id,
        name: (p.name || "").toString(),
        category: (p.category || "").toString(),
        price: Number(p.price) || 0,
        image: (p.image || "").toString(),
        size,
        color,
        quantity: q,
      });
    }

    saveCart(cart);
    return true;
  }

  // updateCartQty(identifier, newQty)
  // identifier can be product id OR "key" (if you used key somewhere)
  function updateCartQty(identifier, newQty) {
    const cart = getCart();
    const q = Math.max(1, parseInt(newQty, 10) || 1);

    let updated = false;

    // If identifier is numeric => update by id (first match)
    const numId = Number(identifier);
    if (!Number.isNaN(numId) && String(identifier).trim() !== "") {
      const it = cart.find((x) => x.id === numId);
      if (it) {
        it.quantity = q;
        updated = true;
      }
    }

    // fallback: if not updated, treat identifier as "key" string
    if (!updated) {
      const key = String(identifier);
      const it2 = cart.find((x) => x.key === key);
      if (it2) {
        it2.quantity = q;
        updated = true;
      }
    }

    if (updated) saveCart(cart);
    return updated;
  }

  // removeFromCart(identifier) - id or key
  function removeFromCart(identifier) {
    const numId = Number(identifier);

    let cart = getCart();

    if (!Number.isNaN(numId) && String(identifier).trim() !== "") {
      cart = cart.filter((x) => x.id !== numId);
    } else {
      const key = String(identifier);
      cart = cart.filter((x) => x.key !== key);
    }

    saveCart(cart);
    return true;
  }

  function clearCart() {
    saveCart([]);
    return true;
  }

  // ------------ ORDERS (Admin-compatible shape) ------------
  function getOrders() {
    const orders = readLS(ORDERS_KEY, []);
    return Array.isArray(orders) ? orders : [];
  }

  function saveOrders(orders) {
    writeLS(ORDERS_KEY, orders);
    window.dispatchEvent(new CustomEvent("orders:updated"));
  }

  // createOrder(payload) -> returns orderId
  // payload should be exactly what your checkout builds
  function createOrder(payload) {
    const p = payload || {};
    const cartItems = Array.isArray(p.items) ? p.items : [];
    if (cartItems.length === 0) return null;

    const id = generateOrderId();
    const t = nowBD();

    const order = {
      id,
      status: "pending",
      createdAt: t.iso,
      orderDate: t.date,
      orderTime: t.time,

      // admin.html expects these FLAT fields:
      customerName: (p.customerName || "").toString(),
      customerPhone: (p.customerPhone || "").toString(),
      customerEmail: (p.customerEmail || "").toString(),
      customerAddress: (p.customerAddress || "").toString(),
      deliveryNote: (p.deliveryNote || "").toString(),

      paymentMethod: (p.paymentMethod || "cod").toString(),
      paymentInfo: p.paymentInfo || {},

      // admin modal expects items with quantity, price, image:
      items: cartItems.map((it) => ({
        id: Number(it.id),
        name: (it.name || "").toString(),
        price: Number(it.price) || 0,
        quantity: Number(it.quantity) || 0,
        size: (it.size || "").toString(),
        color: (it.color || "").toString(),
        image: (it.image || "").toString(),
      })),

      total: Number(p.total) || 0,
      deliveredDate: "",
    };

    const orders = getOrders();
    orders.unshift(order);
    saveOrders(orders);

    return id;
  }

  function updateOrderStatus(orderId, status) {
    const orders = getOrders();
    const idx = orders.findIndex((o) => o.id === orderId);
    if (idx === -1) return false;

    orders[idx].status = status;

    if (status === "delivered") {
      orders[idx].deliveredDate = nowBD().date;
    }

    saveOrders(orders);
    return true;
  }

  function deleteOrder(orderId) {
    const orders = getOrders().filter((o) => o.id !== orderId);
    saveOrders(orders);
    return true;
  }

  // ------------ Admin UI Helpers ------------
  function statusText(st) {
    return (
      {
        pending: "Pending",
        processing: "Processing",
        delivered: "Delivered",
        cancelled: "Cancelled",
      }[st] || st
    );
  }

  function statusBadgeClass(st) {
    return (
      {
        pending: "st st-p",
        processing: "st st-pr",
        delivered: "st st-d",
        cancelled: "st st-c",
      }[st] || "st st-p"
    );
  }

  // ------------ Expose globally ------------
  window.money = money;

  window.getCart = getCart;
  window.cartCount = cartCount;
  window.cartTotal = cartTotal;
  window.addToCart = addToCart;
  window.updateCartQty = updateCartQty;
  window.removeFromCart = removeFromCart;
  window.clearCart = clearCart;

  window.getOrders = getOrders;
  window.createOrder = createOrder;
  window.updateOrderStatus = updateOrderStatus;
  window.deleteOrder = deleteOrder;

  window.statusText = statusText;
  window.statusBadgeClass = statusBadgeClass;
})();
