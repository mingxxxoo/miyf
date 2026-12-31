package cn.miyf.kitchen.repository;

import cn.miyf.kitchen.bean.vo.CommunityCommentVo;
import cn.miyf.kitchen.bean.vo.CommunityCountsVo;
import cn.miyf.kitchen.bean.vo.CommunityPostVo;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

/** 圈子按递增主键倒序翻页，删除和取消点赞均在 SQL 内限定本人。 */
@Mapper
public interface CommunityRepository {
    /** 在分页前按需限定发布人，保证本人动态也能按游标连续翻页。 */
    @Select("""
            <script>
            SELECT p.id::text AS id, u.nickname, u.avatar_url AS "avatarUrl", p.content,
                   p.user_id = #{uid} AS mine, (extract(epoch FROM p.create_time)*1000)::bigint AS "timestamp",
                   p.image_ids AS "imageIds", p.dish_name AS "dishName",
                   p.recipe_snapshot AS "recipeSnapshot",
                   EXISTS(SELECT 1 FROM community_like WHERE post_id=p.id AND user_id=#{uid}) AS liked,
                   (SELECT count(*) FROM community_like WHERE post_id=p.id) AS "likeCount",
                   (SELECT count(*) FROM community_comment WHERE post_id=p.id) AS "commentCount"
            FROM community_post p LEFT JOIN kitchen_user u ON u.id=p.user_id
            WHERE p.id &lt; #{before}
            <if test="mine">AND p.user_id = #{uid}</if>
            ORDER BY p.id DESC LIMIT 10
            </script>
            """)
    List<CommunityPostVo> posts(@Param("uid") Long uid, @Param("before") long before, @Param("mine") boolean mine);

    /** 保存经权限校验的菜品快照及图片。 */
    @Insert("""
            INSERT INTO community_post(user_id,content,image_ids,dish_id,dish_name,recipe_snapshot)
            VALUES (#{uid},#{content},#{images},#{dishId},#{dishName},#{recipeSnapshot})
            """)
    void publish(@Param("uid") Long uid, @Param("content") String content, @Param("images") String images,
                 @Param("dishId") Long dishId, @Param("dishName") String dishName,
                 @Param("recipeSnapshot") String recipeSnapshot);

    /** 删除本人动态，关联互动由外键级联清除。 */
    @Delete("DELETE FROM community_post WHERE id=#{id} AND user_id=#{uid}")
    int deletePost(@Param("id") Long id, @Param("uid") Long uid);

    /** 唯一键保证重复点赞不叠加。 */
    @Insert("""
            INSERT INTO community_like(post_id,user_id)
            SELECT id,#{uid} FROM community_post WHERE id=#{id} ON CONFLICT DO NOTHING
            """)
    void like(@Param("id") Long id, @Param("uid") Long uid);

    /** 取消本人的点赞。 */
    @Delete("DELETE FROM community_like WHERE post_id=#{id} AND user_id=#{uid}")
    void unlike(@Param("id") Long id, @Param("uid") Long uid);

    /** 按层级分页，回复不占用主评论的分页名额。 */
    @Select("""
            <script>
            SELECT c.id::text AS id, u.nickname, u.avatar_url AS "avatarUrl", c.content,
                   c.parent_id::text AS "parentId",
                   (SELECT count(*) FROM community_comment r WHERE r.parent_id=c.id) AS "replyCount",
                   c.user_id = #{uid} AS mine, (extract(epoch FROM c.create_time)*1000)::bigint AS "timestamp"
            FROM community_comment c LEFT JOIN kitchen_user u ON u.id=c.user_id
            WHERE c.post_id=#{id} AND c.id &lt; #{before}
            <choose>
              <when test="parentId != null">AND c.parent_id=#{parentId}</when>
              <otherwise>AND c.parent_id IS NULL</otherwise>
            </choose>
            ORDER BY c.id DESC LIMIT 21
            </script>
            """)
    List<CommunityCommentVo> comments(@Param("id") Long id, @Param("uid") Long uid,
            @Param("before") long before, @Param("parentId") Long parentId);

    /** 在同一条语句中校验主评论，防止跨动态回复或嵌套回复。 */
    @Insert("""
            INSERT INTO community_comment(post_id,user_id,content,parent_id)
            SELECT p.id,#{uid},#{content},#{parentId,jdbcType=BIGINT} FROM community_post p
            WHERE p.id=#{id} AND (CAST(#{parentId} AS bigint) IS NULL OR EXISTS (
                SELECT 1 FROM community_comment c
                WHERE c.id=#{parentId,jdbcType=BIGINT} AND c.post_id=p.id AND c.parent_id IS NULL
            ))
            """)
    int comment(@Param("id") Long id, @Param("uid") Long uid, @Param("content") String content,
            @Param("parentId") Long parentId);

    /** 从实际删除行取得计数范围，避免信任客户端传入的动态或主评论编号。 */
    record DeletedComment(Long postId, Long parentId) {}

    /** 只能删除本人评论，主评论的回复由外键级联删除。 */
    @Select(value = """
            DELETE FROM community_comment WHERE id=#{id} AND user_id=#{uid}
            RETURNING post_id AS "postId", parent_id AS "parentId"
            """, affectData = true)
    DeletedComment deleteComment(@Param("id") Long id, @Param("uid") Long uid);

    /** 在级联操作完成后用同一快照统计动态总数及指定主评论的回复数。 */
    @Select("""
            SELECT count(*) AS "commentCount",
                   count(*) FILTER (WHERE parent_id=#{parentId,jdbcType=BIGINT}) AS "replyCount"
            FROM community_comment WHERE post_id=#{id}
            """)
    CommunityCountsVo counts(@Param("id") Long id, @Param("parentId") Long parentId);
}
