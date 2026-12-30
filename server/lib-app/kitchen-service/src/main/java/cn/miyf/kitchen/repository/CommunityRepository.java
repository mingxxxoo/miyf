package cn.miyf.kitchen.repository;

import cn.miyf.kitchen.bean.vo.CommunityCommentVo;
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
            INSERT INTO community_post(user_id,content,image_ids,dish_id,dish_name)
            VALUES (#{uid},#{content},#{images},#{dishId},#{dishName})
            """)
    void publish(@Param("uid") Long uid, @Param("content") String content, @Param("images") String images,
                 @Param("dishId") Long dishId, @Param("dishName") String dishName);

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

    /** 分页读取某条动态的评论。 */
    @Select("""
            SELECT c.id::text AS id, u.nickname, u.avatar_url AS "avatarUrl", c.content,
                   c.user_id = #{uid} AS mine, (extract(epoch FROM c.create_time)*1000)::bigint AS "timestamp"
            FROM community_comment c LEFT JOIN kitchen_user u ON u.id=c.user_id
            WHERE c.post_id=#{id} AND c.id < #{before} ORDER BY c.id DESC LIMIT 20
            """)
    List<CommunityCommentVo> comments(@Param("id") Long id, @Param("uid") Long uid, @Param("before") long before);

    /** 仅允许在仍存在的动态下评论。 */
    @Insert("""
            INSERT INTO community_comment(post_id,user_id,content)
            SELECT id,#{uid},#{content} FROM community_post WHERE id=#{id}
            """)
    int comment(@Param("id") Long id, @Param("uid") Long uid, @Param("content") String content);

    /** 只能删除本人评论。 */
    @Delete("DELETE FROM community_comment WHERE id=#{id} AND user_id=#{uid}")
    int deleteComment(@Param("id") Long id, @Param("uid") Long uid);
}
