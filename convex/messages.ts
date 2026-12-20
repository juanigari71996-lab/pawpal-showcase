import { query, mutation, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { visibles } from "./insignias";
import { Id } from "./_generated/dataModel";
import { resolveUser } from "./_helpers/auth";
import { programarPush } from "./_helpers/push";
import { reservaDeLaCharla } from "./_helpers/avisosDueno";

// Charla que empezó con "Lo quiero" en una tienda (convex/tienda.ts): a quien compra se le muestra el negocio
// (nombre y logo) en vez de la persona dueña de la cuenta; al negocio se le marca que es una consulta de su tienda.
async function tiendaDeCharla(ctx: any, conv: any, otherUserId: Id<"users">) {
  if (!conv.tiendaId) return null;
  const negocio = await ctx.db.get(conv.tiendaId);
  if (!negocio) return null;
  return {
    businessId: negocio._id as Id<"businesses">,
    nombre: negocio.businessName as string,
    logoUrl: (negocio.logoUrl ?? undefined) as string | undefined,
    soyElNegocio: negocio.userId !== otherUserId,
  };
}

// Helper to get or create a conversation between two users
async function getOrCreateConversation(
  ctx: MutationCtx,
  userId1: Id<"users">,
  userId2: Id<"users">,
  bookingId?: Id<"bookings">
) {
  // Sort IDs to ensure consistent ordering
  const [participant1Id, participant2Id] =
    userId1 < userId2 ? [userId1, userId2] : [userId2, userId1];

  // Try to find existing conversation
  const existing = await ctx.db
    .query("conversations")
    .withIndex("by_participants", (q) =>
      q.eq("participant1Id", participant1Id).eq("participant2Id", participant2Id)
    )
    .unique();

  if (existing) {
    return existing;
  }

  // Validate relationship
  const [user1, user2] = await Promise.all([
    ctx.db.get(userId1),
    ctx.db.get(userId2),
  ]);
  if (!user1 || !user2) throw new Error("Usuario no encontrado");

  const user1Role = user1.role;
  const user2Role = user2.role;

  // Owner → Sitter is always allowed (marketplace flow)
  const isOwnerToSitter = user1Role === "owner" && user2Role === "sitter";

  if (!isOwnerToSitter) {
    // For all other cases, require a booking or favorite in common
    const sharedBooking = await ctx.db
      .query("bookings")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", userId1))
      .first();
    const sharedBooking2 = await ctx.db
      .query("bookings")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", userId2))
      .first();
    const hasBooking = !!(
      (sharedBooking && sharedBooking.sitterId === userId2) ||
      (sharedBooking2 && sharedBooking2.sitterId === userId1) ||
      bookingId
    );
    if (!hasBooking) {
      const fav = await ctx.db
        .query("favorites")
        .withIndex("by_ownerId", (q) => q.eq("ownerId", userId1))
        .collect();
      const hasFav = fav.some((f) => f.sitterId === userId2) || false;
      const fav2 = await ctx.db
        .query("favorites")
        .withIndex("by_ownerId", (q) => q.eq("ownerId", userId2))
        .collect();
      const hasFav2 = fav2.some((f) => f.sitterId === userId1) || false;
      if (!hasFav && !hasFav2) {
        throw new Error("No podés enviar mensaje sin una reserva o favorito en común");
      }
    }
  }

  // Rate limit: max 10 new conversations INITIATED by this user per day
  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const initiatedConvos = await ctx.db
    .query("conversations")
    .withIndex("by_initiatedBy", (q) => q.eq("initiatedBy", userId1))
    .collect();
  const recentCount = initiatedConvos
    .filter((c) => c._creationTime >= oneDayAgo)
    .length;
  if (recentCount >= 10) {
    throw new Error("Alcanzaste el límite de conversaciones nuevas por día. Intentá mañana.");
  }

  // Create new conversation
  const now = Date.now();
  const conversationId = await ctx.db.insert("conversations", {
    participant1Id,
    participant2Id,
    bookingId,
    initiatedBy: userId1,
    unreadCount1: 0,
    unreadCount2: 0,
    isArchived1: false,
    isArchived2: false,
    updatedAt: now,
  });

  const conversation = await ctx.db.get(conversationId);
  if (!conversation) {
    throw new Error("Failed to create conversation");
  }
  return conversation;
}

// Get all conversations for the current user
export const getConversations = query({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) return [];

    // Get conversations where user is participant1
    const conversations1 = await ctx.db
      .query("conversations")
      .withIndex("by_participant1", (q) => q.eq("participant1Id", user._id))
      .collect();

    // Get conversations where user is participant2
    const conversations2 = await ctx.db
      .query("conversations")
      .withIndex("by_participant2", (q) => q.eq("participant2Id", user._id))
      .collect();

    const allConversations = [...conversations1, ...conversations2];

    // Enrich with other user info
    const enrichedConversations = await Promise.all(
      allConversations.map(async (conv) => {
        const otherUserId =
          conv.participant1Id === user._id
            ? conv.participant2Id
            : conv.participant1Id;
        const otherUser = await ctx.db.get(otherUserId);
        if (!otherUser) return null;

        const unreadCount =
          conv.participant1Id === user._id
            ? conv.unreadCount1
            : conv.unreadCount2;

        const isArchived =
          conv.participant1Id === user._id
            ? conv.isArchived1
            : conv.isArchived2;

        // Get booking if exists
        let booking = null;
        if (conv.bookingId) {
          const bookingDoc = await ctx.db.get(conv.bookingId);
          if (bookingDoc) {
            const service = await ctx.db.get(bookingDoc.serviceId);
            booking = {
              _id: bookingDoc._id,
              startDate: bookingDoc.startDate,
              serviceName: service?.name || "Servicio",
              status: bookingDoc.status,
            };
          }
        }

        const tienda = await tiendaDeCharla(ctx, conv, otherUserId);
        const comoTienda = tienda && !tienda.soyElNegocio;

        return {
          _id: conv._id,
          otherUser: {
            _id: otherUser._id,
            name: comoTienda ? tienda.nombre : otherUser.name,
            avatarUrl: comoTienda ? (tienda.logoUrl ?? otherUser.avatarUrl) : otherUser.avatarUrl,
            role: otherUser.role,
            tienda,
            // Fila C (23/11): DNI aprobado, para el sello "Verificado" en la lista de Mensajes. En una tienda no va (es de la persona)
            verificado: !comoTienda && otherUser.verificationStatus === "approved",
          },
          lastMessage: conv.lastMessageText
            ? {
                content: conv.lastMessageText,
                createdAt: conv.lastMessageAt,
                isFromMe: conv.lastMessageSenderId === user._id,
              }
            : null,
          unreadCount,
          isArchived,
          booking,
          updatedAt: conv.updatedAt,
        };
      })
    );

    // Filter out nulls and sort by most recent
    return enrichedConversations
      .filter(Boolean)
      .sort((a, b) => (b?.updatedAt ?? 0) - (a?.updatedAt ?? 0));
  },
});

// Get messages for a specific conversation
export const getMessages = query({
  args: {
    conversationId: v.id("conversations"),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) return [];

    // Verify user is part of this conversation
    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation) return [];

    if (
      conversation.participant1Id !== user._id &&
      conversation.participant2Id !== user._id
    ) {
      throw new Error("No tienes permiso para ver esta conversación");
    }

    const messages = await ctx.db
      .query("messages")
      .withIndex("by_conversationId", (q) =>
        q.eq("conversationId", args.conversationId)
      )
      .collect();

    // Sort by creation time (oldest first for chat display)
    messages.sort((a, b) => a._creationTime - b._creationTime);

    return messages
      .filter((msg) => !msg.isDeleted)
      .map((msg) => ({
        _id: msg._id,
        senderId: msg.senderId,
        content: msg.content,
        messageType: msg.messageType,
        imageUrl: msg.imageUrl,
        isRead: msg.isRead,
        createdAt: msg._creationTime,
        isFromMe: msg.senderId === user._id,
      }));
  },
});

// Get conversation info (other user details)
export const getConversationInfo = query({
  args: {
    conversationId: v.id("conversations"),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) return null;

    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation) return null;

    // Verify user is part of this conversation
    if (
      conversation.participant1Id !== user._id &&
      conversation.participant2Id !== user._id
    ) {
      return null;
    }

    // Get other user
    const otherUserId =
      conversation.participant1Id === user._id
        ? conversation.participant2Id
        : conversation.participant1Id;
    const otherUser = await ctx.db.get(otherUserId);
    if (!otherUser) return null;

    // Get booking if exists
    let booking = null;
    {
      // DUENO-15: si el dueño escribió antes de reservar, la charla vieja no tenía la reserva: la última entre los dos
      const bookingDoc = await reservaDeLaCharla(ctx, conversation);
      if (bookingDoc) {
        const service = await ctx.db.get(bookingDoc.serviceId);
        booking = {
          _id: bookingDoc._id,
          startDate: bookingDoc.startDate,
          startTime: bookingDoc.startTime,
          serviceName: service?.name || "Servicio",
          status: bookingDoc.status,
          // Para "Reservar de nuevo" desde el chat (23/11, ítem 4)
          sitterId: bookingDoc.sitterId,
          serviceId: bookingDoc.serviceId,
        };
      }
    }

    const tienda = await tiendaDeCharla(ctx, conversation, otherUserId);
    const comoTienda = tienda && !tienda.soyElNegocio;

    return {
      otherUser: {
        _id: otherUser._id,
        name: comoTienda ? tienda.nombre : otherUser.name,
        avatarUrl: comoTienda ? (tienda.logoUrl ?? otherUser.avatarUrl) : otherUser.avatarUrl,
        role: otherUser.role,
        // Insignias que eligió mostrar (convex/insignias.ts); en una tienda no van (son de la persona)
        insignias: comoTienda ? [] : visibles(otherUser, null),
        tienda,
        // Fila C (23/11): sello "Verificado" en el encabezado del chat (en una tienda no va, como las insignias);
        // "Ver perfil" solo si tiene perfil de cuidador (PANTALLAS-9)
        verificado: !comoTienda && otherUser.verificationStatus === "approved",
        esCuidador: (otherUser.roles ?? [otherUser.role]).includes("sitter"),
      },
      booking,
    };
  },
});

// Send a message
export const sendMessage = mutation({
  args: {
    receiverId: v.id("users"),
    content: v.string(),
    messageType: v.optional(
      v.union(
        v.literal("text"),
        v.literal("image"),
        v.literal("system"),
        v.literal("booking_request"),
        v.literal("booking_update")
      )
    ),
    imageUrl: v.optional(v.string()),
    bookingId: v.optional(v.id("bookings")),
  },
  handler: async (ctx, args) => {
    const sender = await resolveUser(ctx);
    if (!sender) throw new Error("Iniciá sesión para enviar mensajes");

    // Block check
    const blocked = await ctx.db
      .query("blockedUsers")
      .withIndex("by_pair", (q) => q.eq("blockerId", args.receiverId).eq("blockedId", sender._id))
      .first();
    if (blocked) throw new Error("No podés enviar mensajes a este usuario");

    // Rate limit: max 30 messages per minute per user
    const oneMinuteAgo = Date.now() - 60 * 1000;
    const recentMessages = await ctx.db
      .query("messages")
      .withIndex("by_senderId", (q) => q.eq("senderId", sender._id))
      .filter((q) => q.gt(q.field("_creationTime"), oneMinuteAgo))
      .collect();
    if (recentMessages.length >= 30) {
      throw new Error("Estás enviando mensajes demasiado rápido. Esperá un momento.");
    }

    // Validate message length
    if (args.content.length > 2000) {
      throw new Error("El mensaje no puede exceder los 2000 caracteres");
    }
    if (!args.content.trim()) {
      throw new Error("El mensaje no puede estar vacío");
    }

    // Validate receiver exists
    const receiver = await ctx.db.get(args.receiverId);
    if (!receiver) throw new Error("Destinatario no encontrado");

    // Get or create conversation
    const conversation = await getOrCreateConversation(
      ctx,
      sender._id,
      args.receiverId,
      args.bookingId
    );

    const now = Date.now();

    // Create message
    const messageId = await ctx.db.insert("messages", {
      conversationId: conversation._id,
      senderId: sender._id,
      content: args.content,
      messageType: args.messageType || "text",
      imageUrl: args.imageUrl,
      bookingId: args.bookingId,
      isRead: false,
      isDeleted: false,
      updatedAt: now,
    });

    // Update conversation with last message info
    const isParticipant1 = sender._id === conversation.participant1Id;
    await ctx.db.patch(conversation._id, {
      lastMessageId: messageId,
      lastMessageText: args.content,
      lastMessageAt: now,
      lastMessageSenderId: sender._id,
      // Increment unread count for the other participant
      ...(isParticipant1
        ? { unreadCount2: conversation.unreadCount2 + 1 }
        : { unreadCount1: conversation.unreadCount1 + 1 }),
      updatedAt: now,
    });

    // Create in-app notification for the recipient
    const preview = args.content.length > 50 ? args.content.substring(0, 50) + "..." : args.content;
    await ctx.db.insert("notifications", {
      userId: args.receiverId,
      title: `Nuevo mensaje de ${sender.name}`,
      body: preview,
      type: "new_message",
      link: `/messages/${conversation._id}`,
      isRead: false,
      updatedAt: now,
    });
    // Push to the recipient's phone (one per chat: a new one replaces the previous)
    await programarPush(ctx, {
      userId: args.receiverId,
      title: sender.name?.split(" ")[0] ?? "Nuevo mensaje",
      body: preview,
      link: `/messages/${conversation._id}`,
      grupo: `chat-${conversation._id}`,
    });

    return messageId;
  },
});

// Mark messages as read
export const markAsRead = mutation({
  args: {
    conversationId: v.id("conversations"),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) return null;

    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation) return null;

    // Verify user is part of this conversation
    if (
      conversation.participant1Id !== user._id &&
      conversation.participant2Id !== user._id
    ) {
      return null;
    }

    const now = Date.now();

    // Get recent unread messages in conversation (limit to last 100 to avoid excessive patching)
    const messages = await ctx.db
      .query("messages")
      .withIndex("by_conversationId", (q) =>
        q.eq("conversationId", args.conversationId)
      )
      .order("desc")
      .take(100);

    // Mark unread messages sent to this user as read
    for (const msg of messages) {
      if (msg.senderId !== user._id && !msg.isRead) {
        await ctx.db.patch(msg._id, {
          isRead: true,
          readAt: now,
          updatedAt: now,
        });
      }
    }

    // Reset unread count for this user
    const isParticipant1 = user._id === conversation.participant1Id;
    await ctx.db.patch(args.conversationId, {
      ...(isParticipant1 ? { unreadCount1: 0 } : { unreadCount2: 0 }),
      updatedAt: now,
    });

    return null;
  },
});

// Get or create conversation with another user
export const getOrCreateConversationId = mutation({
  args: {
    otherUserId: v.id("users"),
    bookingId: v.optional(v.id("bookings")),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("Inicia sesion para enviar mensajes");

    const conversation = await getOrCreateConversation(
      ctx,
      user._id,
      args.otherUserId,
      args.bookingId
    );

    return conversation._id;
  },
});

// Block a user
export const blockUser = mutation({
  args: { blockedId: v.id("users") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    const existing = await ctx.db
      .query("blockedUsers")
      .withIndex("by_pair", (q) => q.eq("blockerId", user._id).eq("blockedId", args.blockedId))
      .first();
    if (existing) return;
    await ctx.db.insert("blockedUsers", {
      blockerId: user._id,
      blockedId: args.blockedId,
      createdAt: Date.now(),
    });
  },
});

// Unblock a user
export const unblockUser = mutation({
  args: { blockedId: v.id("users") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    const existing = await ctx.db
      .query("blockedUsers")
      .withIndex("by_pair", (q) => q.eq("blockerId", user._id).eq("blockedId", args.blockedId))
      .first();
    if (existing) await ctx.db.delete(existing._id);
  },
});

// Check block status between current user and another user
export const getBlockStatus = query({
  args: { otherUserId: v.id("users") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) return { iBlockedThem: false, theyBlockedMe: false };

    const [iBlockedThem, theyBlockedMe] = await Promise.all([
      ctx.db
        .query("blockedUsers")
        .withIndex("by_pair", (q) => q.eq("blockerId", user._id).eq("blockedId", args.otherUserId))
        .first(),
      ctx.db
        .query("blockedUsers")
        .withIndex("by_pair", (q) => q.eq("blockerId", args.otherUserId).eq("blockedId", user._id))
        .first(),
    ]);

    return { iBlockedThem: !!iBlockedThem, theyBlockedMe: !!theyBlockedMe };
  },
});

// Report a user
export const reportUser = mutation({
  args: {
    reportedId: v.id("users"),
    reason: v.string(),
    comment: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    await ctx.db.insert("userReports", {
      reporterId: user._id,
      reportedId: args.reportedId,
      reason: args.reason,
      comment: args.comment,
      resolved: false,
      createdAt: Date.now(),
    });
  },
});
